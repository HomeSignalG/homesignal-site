// trial-admin — the founder's side of "Request a 10-Report Trial": list the requests (with how fresh each ZIP's data is) and decide them.
//
// Admin only: `authorizeAdmin` (a signed-in user whose email is in public.dashboard_admins), the same gate every internal function uses. The
// gateway's JWT check alone would let the public anon key through. Nothing in the request body is read before that gate passes.
//
// Approve makes a single-use link (the token is random, only its hash is stored, it lives 15 minutes) and emails it. The link opens a page with a
// CONFIRM button; only pressing the button redeems it, so an email scanner that merely opens the link cannot use it up.
import { authorizeAdmin, readBounded, reply, TOO_LARGE, corsFor } from '../_shared/admin-gate.ts';
import type { AdminGateDeps } from '../_shared/admin-gate.ts';
import { DataUnavailable } from '../_shared/service-rest.ts';
import { approvedEmail, declinedEmail, needsDataEmail, newToken, sha256Hex, TrialRefused } from '../_shared/trial-request.ts';
import type { Mail, TrialRow } from '../_shared/trial-request.ts';

export type Deps = AdminGateDeps & {
  /** The admin's email, recorded with each decision. */
  list: () => Promise<TrialRow[]>;
  decide: (id: string, status: string, notes: string, admin: string) => Promise<{ id: string; email: string; zip_code: string; status: string; name: string | null }>;
  issueLink: (id: string, tokenHash: string) => Promise<{ email: string; name: string | null; zip_code: string }>;
  send: (to: string, mail: Mail, key: string) => Promise<void>;
  /** How many reports a trial holds (public.trial_config), for the approval email. */
  reportCount: () => Promise<number>;
  /** The public address of the confirm page. */
  accessUrl: (token: string) => string;
  now: () => Date;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECISIONS = ['approved', 'needs_data', 'declined'];
const NOTES_MAX = 1000;

export function makeHandler(deps: Deps): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsFor(req) });
    if (req.method === 'GET') return reply(req, { product: 'HOMESIGNAL TRIAL REQUESTS (admin)', method: 'POST { action: "list" } | { action: "decide", id, decision, notes? } | { action: "resend_link", id }' });
    if (req.method !== 'POST') return reply(req, { error: 'method_not_allowed' }, 405);

    // who is asking, settled before anything they sent is read
    const refused = await authorizeAdmin(req, deps);
    if (refused) return refused;
    const admin = (await deps.authenticate(/^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')![1]))?.email ?? 'admin';

    const body = await readBounded(req);
    if (body === TOO_LARGE) return reply(req, { error: 'too_large' }, 413);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(req, { error: 'bad_request' }, 400);
    const b = body as Record<string, unknown>;

    try {
      if (b.action === 'list') return reply(req, { status: 'OK', requests: await deps.list() });

      if (typeof b.id !== 'string' || !UUID.test(b.id)) return reply(req, { error: 'bad_request', detail: 'id' }, 400);

      async function sendApproval(id: string): Promise<boolean> {
        const token = newToken();
        const who = await deps.issueLink(id, await sha256Hex(token));
        try {
          await deps.send(who.email, approvedEmail(who.name, who.zip_code, deps.accessUrl(token), await deps.reportCount()), 'trial-approved-' + token.slice(0, 16));
          return true;
        } catch { return false; }
      }

      if (b.action === 'resend_link') {
        try { return reply(req, { status: 'OK', email_sent: await sendApproval(b.id) }); }
        catch (e) { if (e instanceof TrialRefused) return reply(req, { error: 'not_approved' }, 409); throw e; }
      }

      if (b.action === 'decide') {
        if (typeof b.decision !== 'string' || !DECISIONS.includes(b.decision)) return reply(req, { error: 'bad_request', detail: 'decision' }, 400);
        const notes = b.notes === undefined ? '' : typeof b.notes === 'string' && b.notes.length <= NOTES_MAX ? b.notes : null;
        if (notes === null) return reply(req, { error: 'bad_request', detail: 'notes' }, 400);
        const r = await deps.decide(b.id, b.decision, notes, admin);
        let sent = true;
        if (b.decision === 'approved') sent = await sendApproval(b.id);
        else {
          const mail = b.decision === 'needs_data' ? needsDataEmail(r.name, r.zip_code) : declinedEmail(r.name);
          sent = await deps.send(r.email, mail, 'trial-' + b.decision + '-' + b.id + '-' + deps.now().getTime()).then(() => true, () => false);
        }
        return reply(req, { status: 'OK', decision: r.status, email_sent: sent });
      }
      return reply(req, { error: 'bad_request', detail: 'action' }, 400);
    } catch (e) {
      if (e instanceof TrialRefused) return reply(req, { error: e.message === 'NOT_FOUND' ? 'not_found' : 'bad_request' }, e.message === 'NOT_FOUND' ? 404 : 400);
      if (e instanceof DataUnavailable) return reply(req, { error: 'data_unavailable' }, 502);
      return reply(req, { error: 'internal' }, 500);
    }
  };
}
