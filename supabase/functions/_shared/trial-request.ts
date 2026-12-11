// THE 10-REPORT TRIAL REQUEST — the pure rules and the database reads, in ONE place (docs/trial-requests.sql owns the decisions that touch rows).
//
// Pure of environment and network: the rpc and fetch arrive as arguments. Used by trial-request (the public form), trial-admin (the founder's
// view) and get-development-activity-report (the access check). The number of reports is the DATABASE's (public.trial_config); nothing here
// holds it.
import { DataUnavailable } from './service-rest.ts';
import type { FetchFn, ServiceRpc } from './service-rest.ts';
import { isMailable } from './email-send.ts';

export const REPORT_TYPES = ['overview', 'development', 'both'] as const;
export type ReportType = typeof REPORT_TYPES[number];
export const STATUSES = ['pending', 'approved', 'needs_data', 'declined'] as const;
export type TrialStatus = typeof STATUSES[number];

/** Domains that hand out throwaway inboxes. A trial is for a real person, so these are refused at the form. */
export const DISPOSABLE_DOMAINS: ReadonlySet<string> = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'guerrillamail.biz', 'guerrillamail.de', 'grr.la', 'sharklasers.com',
  'guerrillamailblock.com', 'pokemail.net', 'spam4.me', '10minutemail.com', '10minutemail.net', '10minemail.com', '20minutemail.com', 'tempmail.com',
  'temp-mail.org', 'temp-mail.io', 'tempmail.net', 'tempmailo.com', 'tempail.com', 'throwawaymail.com', 'trashmail.com', 'trashmail.net', 'trashmail.de',
  'yopmail.com', 'yopmail.net', 'yopmail.fr', 'cool.fr.nf', 'jetable.org', 'nospam.ze.tc', 'getnada.com', 'nada.email', 'dispostable.com', 'maildrop.cc',
  'mailnesia.com', 'mailcatch.com', 'mintemail.com', 'mytemp.email', 'moakt.com', 'tmpmail.net', 'tmpmail.org', 'fakeinbox.com', 'fakemail.net',
  'emailondeck.com', 'getairmail.com', 'harakirimail.com', 'inboxbear.com', 'mail-temp.com', 'mailforspam.com', 'mailtemp.info', 'mohmal.com',
  'burnermail.io', 'spamgourmet.com', 'spambox.us', 'spamex.com', 'tempinbox.com', 'tempr.email', 'discard.email', 'discardmail.com', 'dropmail.me',
  'emltmp.com', 'fexbox.org', 'fexpost.com', 'mail.tm', 'mailpoof.com', 'minuteinbox.com', 'mvrht.net', 'owlymail.com', 'proxymail.eu', 'rcpt.at',
  'safetymail.info', 'sneakemail.com', 'spamfree24.org', 'tafmail.com', 'trbvm.com', 'wegwerfmail.de', 'wegwerfmail.net', 'zetmail.com', 'anonaddy.me',
  'armyspy.com', 'cuvox.de', 'dayrep.com', 'einrot.com', 'fleckens.hu', 'gustr.com', 'jourrapide.com', 'rhyta.com', 'superrito.com', 'teleworm.us',
  '33mail.com', 'byom.de', 'clrmail.com', 'deadaddress.com', 'e4ward.com', 'gishpuppy.com', 'incognitomail.org', 'mailexpire.com', 'mailinater.com',
  'mailmoat.com', 'mailzilla.com', 'mt2015.com', 'nowmymail.com', 'objectmail.com', 'pjjkp.com', 'quickinbox.com', 'receiveee.com', 'selfdestructingmail.com',
  'sogetthis.com', 'spamherelots.com', 'spaml.com', 'supermailer.jp', 'tempemail.net', 'thankyou2010.com', 'trash-mail.com', 'twinmail.de', 'yuurok.com',
]);

/** The domain of a mailable address, lowercased; null when the text is not an address. */
export function domainOf(email: string): string | null {
  if (!isMailable(email)) return null;
  return email.slice(email.lastIndexOf('@') + 1).toLowerCase();
}

/** A disposable domain, or any subdomain of one ("x.mailinator.com"). */
export function isDisposable(email: string): boolean {
  const d = domainOf(email);
  if (!d) return false;
  const parts = d.split('.');
  for (let i = 0; i < parts.length - 1; i++) if (DISPOSABLE_DOMAINS.has(parts.slice(i).join('.'))) return true;
  return false;
}

/**
 * ONE normalization, used for the unique index and for the sign-in match: lowercase; for Gmail (and googlemail.com, which is the same mailbox) the
 * dots in the name and everything after a "+" are dropped; for every other provider only the "+tag" is dropped. Returns null for text that is
 * not an address.
 */
export function normalizeEmail(email: string): string | null {
  const t = String(email ?? '').trim().toLowerCase();
  if (!isMailable(t)) return null;
  const at = t.lastIndexOf('@');
  let local = t.slice(0, at), domain = t.slice(at + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  const plus = local.indexOf('+');
  if (plus >= 0) local = local.slice(0, plus);
  if (domain === 'gmail.com') local = local.replace(/\./g, '');
  if (!local) return null;
  return local + '@' + domain;
}

export type TrialForm = { email: string; emailNormalized: string; zip: string; reportType: ReportType; name: string; company: string; useCase: string };
export const NAME_MAX = 120, COMPANY_MAX = 160, USE_MAX = 500;

const CONTROL = /[\u0000-\u001f\u007f]/;
const clean = (v: unknown, max: number): string | null => {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s.length > max || CONTROL.test(s.replace(/[\r\n\t]/g, ' ')) ? null : s.replace(/\s+/g, ' ');
};

/** The form as the founder specified it. Returns the checked form, or the name of the field that is wrong. */
export function validateForm(b: Record<string, unknown>): TrialForm | { field: string; reason?: 'disposable' } {
  const emailRaw = typeof b.email === 'string' ? b.email.trim() : '';
  const emailNormalized = normalizeEmail(emailRaw);
  if (!emailNormalized) return { field: 'email' };
  if (isDisposable(emailRaw)) return { field: 'email', reason: 'disposable' };
  const zip = typeof b.zip === 'string' ? b.zip.trim() : typeof b.zip === 'number' ? String(b.zip) : '';
  if (!/^[0-9]{5}$/.test(zip)) return { field: 'zip' };
  if (typeof b.report_type !== 'string' || !(REPORT_TYPES as readonly string[]).includes(b.report_type)) return { field: 'report_type' };
  const name = clean(b.name, NAME_MAX); if (name === null) return { field: 'name' };
  const company = clean(b.company, COMPANY_MAX); if (company === null) return { field: 'company' };
  const useCase = clean(b.use_case, USE_MAX); if (useCase === null) return { field: 'use_case' };
  return { email: emailRaw, emailNormalized, zip, reportType: b.report_type as ReportType, name, company, useCase };
}

// ── tokens: 32 random bytes in the link; only the SHA-256 is stored ─────────────────────────────────────────────────────────────────
export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function newToken(): string {
  const a = new Uint8Array(32); crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const TOKEN_SHAPE = /^[0-9a-f]{64}$/;
export const LINK_MINUTES = 15;

// ── the plain-text emails ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Mail = { subject: string; text: string };
const greet = (name: string | null | undefined) => (name && name.trim() ? 'Hi ' + name.trim().split(' ')[0] + ',' : 'Hi,');
const SIGN = '\nThe HomeSignal team\n';
const TYPE_WORDS: Record<string, string> = { overview: 'Overview', development: 'Development', both: 'Overview and Development' };

export function receivedEmail(name: string | null, zip: string): Mail {
  return { subject: 'We received your trial request',
    text: [greet(name), '', 'Thanks for asking for a 10-report trial for ZIP code ' + zip + '.', 'We will check that ZIP code and reply within 1 business day.', SIGN].join('\n') };
}
export function approvedEmail(name: string | null, zip: string, link: string, reports: number): Mail {
  return { subject: 'Your HomeSignal trial is approved',
    text: [greet(name), '', 'Your trial for ZIP code ' + zip + ' is approved. It includes ' + reports + ' reports for properties in that ZIP code.', '',
      'Open this link and press the confirm button. It works once and expires in ' + LINK_MINUTES + ' minutes:', link, '',
      'Then sign in on the Development Reports page with this same email address. If the link has expired, reply to this email and we will send a new one.', SIGN].join('\n') };
}
export function needsDataEmail(name: string | null, zip: string): Mail {
  return { subject: 'About your HomeSignal trial request',
    text: [greet(name), '', 'We do not have enough current data for ZIP code ' + zip + ' yet, so we have not approved your trial for it.', '',
      'We are refreshing that ZIP code now. Reply to this email and we will tell you when it is ready, or tell us a nearby ZIP code you would like to try instead.', SIGN].join('\n') };
}
export function declinedEmail(name: string | null): Mail {
  return { subject: 'About your HomeSignal trial request',
    text: [greet(name), '', 'Thank you for your interest. We are not able to offer a trial for this request.', 'If you think this is a mistake, reply to this email and tell us more about how you would use HomeSignal reports.', SIGN].join('\n') };
}
export function adminAlertEmail(f: { email: string; zip: string; reportType: string }): Mail {
  return { subject: 'Trial request: ' + f.zip + ' (' + (TYPE_WORDS[f.reportType] ?? f.reportType) + ')',
    text: ['New trial request.', '', 'Email: ' + f.email, 'ZIP code: ' + f.zip, 'Report type: ' + (TYPE_WORDS[f.reportType] ?? f.reportType), '', 'Review it in the trial requests page.'].join('\n') };
}

// ── Cloudflare Turnstile ────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Fails CLOSED: no secret, no token, a network fault or a "not success" answer all refuse the request. */
export async function verifyTurnstile(fetchFn: FetchFn, secret: string, token: unknown, ip: string | null): Promise<boolean> {
  if (!secret || typeof token !== 'string' || !token || token.length > 2048) return false;
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set('remoteip', ip);
  try {
    const r = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    if (!r.ok) return false;
    const j = await r.json().catch(() => null);
    return !!j && j.success === true;
  } catch { return false; }
}

// ── the database reads (every decision is a database function) ──────────────────────────────────────────────────────────────────────
export type TrialStanding = { id: string; status: TrialStatus; email_verified: boolean; zip_code: string; reports_remaining: number; report_type: ReportType; reports_total: number };
export type TrialRow = {
  id: string; created_at: string; email: string; zip_code: string; report_type: string; name: string | null; company: string | null; use_case: string | null; status: string;
  email_verified: boolean; reports_remaining: number; approved_at: string | null; admin_notes: string | null;
  zip_last_updated: string | null; zip_dev_records: number | null; zip_facility_records: number | null;
};

export function makeTrialReads(rpc: ServiceRpc) {
  async function call(fn: string, args: Record<string, unknown>): Promise<unknown> {
    const { data, error } = await rpc(fn, args);
    if (error) throw new TrialRefused(error.message);
    return data;
  }
  return {
    formRateClaim: async (ipHash: string, emailNorm: string) => (await call('trial_rate_claim', { p_ip_hash: ipHash, p_email_norm: emailNorm })) === true,
    submit: async (f: TrialForm) => (await call('trial_submit', { p_email: f.email, p_email_norm: f.emailNormalized, p_zip: f.zip, p_type: f.reportType, p_name: f.name, p_company: f.company, p_use: f.useCase })) as { status: 'created' | 'duplicate'; id?: string },
    list: async () => { const d = await call('trial_admin_list', {}); if (!Array.isArray(d)) throw new DataUnavailable('shape'); return d as TrialRow[]; },
    decide: async (id: string, status: string, notes: string, admin: string) => (await call('trial_decide', { p_id: id, p_status: status, p_notes: notes, p_admin: admin })) as { id: string; email: string; zip_code: string; status: string; name: string | null },
    issueLink: async (id: string, tokenHash: string) => (await call('trial_issue_link', { p_id: id, p_token_hash: tokenHash, p_minutes: LINK_MINUTES })) as { email: string; name: string | null; zip_code: string },
    redeem: async (tokenHash: string) => ((await call('trial_redeem', { p_token_hash: tokenHash })) as { status: string }).status === 'ok',
    standing: async (emailNorm: string) => (await call('trial_standing', { p_email_norm: emailNorm })) as TrialStanding | null,
    runGet: async (id: string, addressHash: string) => (await call('trial_run_get', { p_id: id, p_address_hash: addressHash })) as Record<string, unknown> | null,
    consume: async (id: string, zip: string, addressHash: string, body: Record<string, unknown>) =>
      (await call('trial_consume', { p_id: id, p_zip: zip, p_address_hash: addressHash, p_body: body })) as { replayed: boolean; body?: Record<string, unknown>; reports_remaining: number },
  };
}

/** The database refused with its own message (NOT_ENTITLED, TRIAL_COMPLETE, NOT_APPROVED, NOT_FOUND ...). */
export class TrialRefused extends Error {}

/** A trial may make reports only when it is approved, its email is confirmed by link, and the person signed in with that email. */
export function trialMayReport(s: TrialStanding | null): s is TrialStanding {
  return !!s && s.status === 'approved' && s.email_verified === true;
}

/** What a person is told about their own trial: never an id. */
export function trialView(s: TrialStanding) {
  return { status: s.status, email_verified: s.email_verified, zip_code: s.zip_code, reports_remaining: s.reports_remaining, reports_total: s.reports_total, report_type: s.report_type };
}
