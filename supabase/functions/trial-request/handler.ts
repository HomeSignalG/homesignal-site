// trial-request — the PUBLIC side of "Request a 10-Report Trial": the form, the confirm button on the emailed link, and "how many reports do I have left".
//
// This file holds the LOGIC and reads no environment and calls no network: everything external arrives through `Deps`, so the whole request
// path is testable without Deno or a database (test/trial-requests.test.mjs). The decisions that touch rows are the database's (docs/trial-requests.sql).
//
// WHO MAY CALL IT: anyone, for `submit` and `redeem` (the gateway's JWT check is off, supabase/config.toml: the form is for people with no account).
// So the form defends itself, in this order, BEFORE any row is written: a hidden field a person never fills (a bot does), the form's own checks
// (including the throwaway-inbox list), Cloudflare Turnstile (fails closed: no secret means no submissions), then the rate limit.
// `status` needs a signed-in person with a confirmed email and answers only about THEIR OWN trial.
import { corsFor, readBounded, reply, TOO_LARGE } from '../_shared/admin-gate.ts';
import { DataUnavailable } from '../_shared/service-rest.ts';
import {
  adminAlertEmail, normalizeEmail, receivedEmail, sha256Hex, TOKEN_SHAPE, TrialRefused, trialView, validateForm,
} from '../_shared/trial-request.ts';
import type { Mail, TrialForm, TrialStanding } from '../_shared/trial-request.ts';

export type Deps = {
  authenticate: (token: string) => Promise<{ email: string; id?: string; confirmed?: boolean } | null>;
  turnstile: (token: unknown, ip: string | null) => Promise<boolean>;
  formRateClaim: (ipHash: string, emailNorm: string) => Promise<boolean>;
  submit: (f: TrialForm) => Promise<{ status: 'created' | 'duplicate'; id?: string }>;
  redeem: (tokenHash: string) => Promise<boolean>;
  standing: (emailNorm: string) => Promise<TrialStanding | null>;
  /** Sends one plain-text email. Never throws a reason that carries the address. */
  send: (to: string, mail: Mail, key: string) => Promise<void>;
  adminEmail: string;
};

const CAPABILITY = {
  product: 'HOMESIGNAL 10-REPORT TRIAL REQUEST',
  method: 'POST { action: "submit", email, zip, report_type, name?, company?, use_case?, turnstile_token, website } | { action: "redeem", token } | { action: "status" } (signed in)',
  writes: ['a pending trial request (submit)', 'the request is marked email-verified (redeem, once, within 15 minutes of approval)'],
};
const SUBMIT_FIELDS = ['action', 'email', 'zip', 'report_type', 'name', 'company', 'use_case', 'turnstile_token', 'website'];

function clientIp(req: Request): string | null {
  const v = req.headers.get('cf-connecting-ip') ?? (req.headers.get('x-forwarded-for') ?? '').split(',')[0];
  const t = (v ?? '').trim();
  return t && t.length <= 64 ? t : null;
}

export function makeHandler(deps: Deps): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsFor(req) });
    if (req.method === 'GET') return reply(req, CAPABILITY);
    if (req.method !== 'POST') return reply(req, { error: 'method_not_allowed' }, 405);

    const body = await readBounded(req);
    if (body === TOO_LARGE) return reply(req, { error: 'too_large' }, 413);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(req, { error: 'bad_request' }, 400);
    const b = body as Record<string, unknown>;

    try {
      if (b.action === 'redeem') {
        if (typeof b.token !== 'string' || !TOKEN_SHAPE.test(b.token) || Object.keys(b).some((k) => k !== 'action' && k !== 'token')) return reply(req, { error: 'link_unusable' }, 400);
        return await deps.redeem(await sha256Hex(b.token)) ? reply(req, { status: 'OK' }) : reply(req, { error: 'link_unusable' }, 400);
      }

      if (b.action === 'status') {
        const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
        if (!token) return reply(req, { error: 'unauthorized' }, 401);
        const user = await deps.authenticate(token);
        if (!user || !user.email || user.confirmed === false) return reply(req, { error: 'unauthorized' }, 401);
        const norm = normalizeEmail(user.email);
        const s = norm ? await deps.standing(norm) : null;
        return reply(req, { status: 'OK', trial: s ? trialView(s) : null });
      }

      if (b.action !== 'submit') return reply(req, { error: 'bad_request' }, 400);

      // 1. the honeypot: a person never sees this field. A bot that fills it is told it worked and nothing is stored.
      if (typeof b.website === 'string' && b.website.trim() !== '') return reply(req, { status: 'OK' });
      const unknown = Object.keys(b).filter((k) => !SUBMIT_FIELDS.includes(k));
      if (unknown.length) return reply(req, { error: 'bad_request', detail: 'unknown field: ' + unknown[0] }, 400);

      // 2. the form's own checks
      const form = validateForm(b);
      if ('field' in form) return reply(req, { error: form.reason === 'disposable' ? 'disposable_email' : 'bad_request', detail: form.field }, 400);

      // 3. the bot check, then 4. the rate limit (a refused attempt writes nothing)
      const ip = clientIp(req);
      if (!(await deps.turnstile(b.turnstile_token, ip))) return reply(req, { error: 'bot_check_failed' }, 400);
      if (!(await deps.formRateClaim(await sha256Hex('trial-ip:' + (ip ?? 'unknown')), form.emailNormalized))) {
        const r = reply(req, { error: 'rate_limited', retry_after_seconds: 3600 }, 429);
        r.headers.set('Retry-After', '3600');
        return r;
      }

      // 5. one trial per person
      const made = await deps.submit(form);
      if (made.status === 'duplicate') return reply(req, { error: 'duplicate' }, 409);

      // 6. the emails: the request is saved, so a mail fault never turns it into an error the person would retry
      const key = 'trial-request-' + (made.id ?? await sha256Hex(form.emailNormalized));
      const tell = (to: string, m: Mail, k: string) => deps.send(to, m, k).catch(() => undefined);
      await Promise.all([
        tell(deps.adminEmail, adminAlertEmail({ email: form.email, zip: form.zip, reportType: form.reportType }), key + '-admin'),
        tell(form.email, receivedEmail(form.name || null, form.zip), key + '-received'),
      ]);
      return reply(req, { status: 'OK' });
    } catch (e) {
      if (e instanceof DataUnavailable) return reply(req, { error: 'data_unavailable' }, 502);
      if (e instanceof TrialRefused) return reply(req, { error: 'bad_request' }, 400);
      return reply(req, { error: 'internal' }, 500); // never the message: it can carry the address
    }
  };
}
