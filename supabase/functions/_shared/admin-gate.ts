// WHO MAY CALL AN INTERNAL EDGE FUNCTION, and the response plumbing every one of them shares — moved here VERBATIM from
// get-development-activity-report/handler.ts so the gate has ONE definition (CLAUDE.md "one canonical truth path").
// The national report and Changes Since Report / Follow both ask `authorizeAdmin`; neither restates it.
//
// WHY THE GATEWAY'S JWT CHECK IS NOT ENOUGH. `verify_jwt = true` proves a token is validly SIGNED. The public anon key is a
// validly signed token, and it is in every page of the site. So the gateway alone leaves an anonymous caller. This gate
// therefore also requires a real SIGNED-IN USER whose email is in public.dashboard_admins. That is an internal diagnostic
// surface, which is what the plan permits before the account, entitlement and quota units (Orders H and L) exist; it is NOT
// a customer surface. When those units land, the entitlement check replaces `isAdmin` HERE, and every function that uses
// this gate changes with it.
//
// PURE of environment and network: the two reads arrive through `AdminGateDeps`.
export const MAX_BODY_BYTES = 4096;
// Derived from the ONE brand contract (docs/brand/): HomeSignal's origins plus the not-yet-active Jody origin. Supporting an
// origin here only lets the browser READ this function's answer; who may call it is still decided by identify() below.
import { BROWSER_ORIGINS } from './brand-origins.generated.ts';
export const ALLOWED_ORIGINS: string[] = [...BROWSER_ORIGINS];

export type AdminGateDeps = {
  authenticate: (token: string) => Promise<{ email: string; id?: string; confirmed?: boolean } | null>;
  isAdmin: (email: string) => Promise<boolean>;
};

export function corsFor(req: Request): Record<string, string> {
  const origin = req.headers.get('origin');
  const h: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Vary': 'Origin',
  };
  if (origin && ALLOWED_ORIGINS.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

export function reply(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    // the response can carry the customer's own address back to them: it is never cacheable
    headers: { ...corsFor(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** A unique object, so no JSON body can ever be mistaken for "too large". */
export const TOO_LARGE = Symbol('too-large');

export async function readBounded(req: Request): Promise<unknown | typeof TOO_LARGE> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return TOO_LARGE;
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return TOO_LARGE;
  try { return JSON.parse(text); } catch { return null; }
}

/**
 * Who is asking — a signed-in user, then an allow-listed one. Returns null when the caller may proceed, or the refusal to
 * send. It reads nothing from the request body: identity is settled BEFORE anything the caller typed is looked at.
 */
export async function authorizeAdmin(req: Request, deps: AdminGateDeps): Promise<Response | null> {
  const who = await identify(req, deps);
  if (who instanceof Response) return who;
  if (!who.admin) return reply(req, { error: 'forbidden' }, 403);
  return null;
}

/** A signed-in user, and whether the allow-list names them. Shared by both gates, so neither can authenticate differently. */
async function identify(req: Request, deps: AdminGateDeps): Promise<Response | { user: { email: string; id?: string; confirmed?: boolean }; admin: boolean }> {
  const auth = req.headers.get('authorization') ?? '';
  const token = /^Bearer\s+(\S+)$/i.exec(auth)?.[1];
  if (!token) return reply(req, { error: 'unauthorized' }, 401);
  let user: { email: string; id?: string; confirmed?: boolean } | null;
  try { user = await deps.authenticate(token); } catch { return reply(req, { error: 'unavailable' }, 502); }
  if (!user || !user.email) return reply(req, { error: 'unauthorized' }, 401); // includes the public anon key: it has no user
  // An email the person has not proved they own is never matched against the allow-list or a trial (audit fix 11, 2026-10-07). `confirmed` is set by
  // the real reader from the auth user's email_confirmed_at, and is false when that is absent, so a missing field fails closed there. Where a caller
  // does not supply it at all (a test stand-in) the gate asks nothing more, which is why only an explicit false refuses here.
  if (user.confirmed === false) return reply(req, { error: 'unauthorized' }, 401);
  let admin: boolean;
  try { admin = await deps.isAdmin(user.email); } catch { return reply(req, { error: 'unavailable' }, 502); }
  return { user, admin };
}

// ── WHO MAY MAKE A DEVELOPMENT ACTIVITY REPORT (build step 5b) ───────────────────────────────────────────────────────────────
//
// An admin, exactly as before, or a member of an ACTIVE, unexpired brokerage evaluation (the 100-report trial). The gate decides
// nothing about the trial itself: whether this person is a member, and of which evaluation, is public.evaluation_usage (built on the
// ONE resolver public.brokerage_membership_of, docs/evaluation-entitlement.sql). This only asks it, by the auth user's id, and reads
// its status. Only the report function uses this gate; Follow / Changes Since Report stay admin-only (authorizeAdmin).

/** A trial as public.evaluation_usage reports it. */
export type TrialState = { status: string; credits_used: number; credits_remaining: number; expired: boolean };
/**
 * `complete` is true for a trial whose 100 free reports are used. Such a member can no longer MAKE a report (the handler refuses it), but
 * their brokerage's stored reports stay readable (build step 6), so the gate lets them through and the handler decides by what they ask.
 */
export type ReportCaller = { kind: 'admin' } | { kind: 'trial'; userId: string; trial: TrialState; complete: boolean } | { kind: 'zip_trial'; trial: ZipTrial };
/**
 * A person's own 10-report trial (docs/trial-requests.sql): approved by the founder, email confirmed by the emailed link, and locked to one ZIP.
 * It is a SEPARATE entitlement from the brokerage trial above: it shares no table, and it is asked only when the person has no brokerage membership.
 */
export type ZipTrial = { id: string; zip: string; remaining: number };
export type ReportGateDeps = AdminGateDeps & {
  trialOf: (userId: string) => Promise<TrialState | null>;
  /** The person's own trial by their CONFIRMED sign-in email; null when there is none, or it is not approved and confirmed. Optional: a caller without it has no such trials. */
  zipTrialOf?: (email: string) => Promise<ZipTrial | null>;
};

/** What a trial member is told about their own trial: never an id. */
export function trialSummary(t: TrialState) {
  return { status: t.status, credits_used: t.credits_used, credits_remaining: t.credits_remaining };
}

/**
 * Whether a trial may make reports now: 'active', 'complete' (its 100 reports are used) or 'ended' (revoked, expired, or any status
 * this code does not know). The ONE reading of a trial's state: the report gate refuses on it and the trial page shows it.
 */
export function trialStanding(t: TrialState): 'active' | 'complete' | 'ended' {
  // a trial whose 100 reports are used is over; making more reports (even free ones) is the paid product's (Order M)
  if (t.status === 'complete') return 'complete';
  if (t.status === 'active' && !t.expired) return 'active';
  return 'ended';
}

export async function authorizeReportCaller(req: Request, deps: ReportGateDeps): Promise<Response | ReportCaller> {
  const who = await identify(req, deps);
  if (who instanceof Response) return who;
  if (who.admin) return { kind: 'admin' };
  if (!who.user.id) return reply(req, { error: 'forbidden' }, 403);
  let trial: TrialState | null;
  try { trial = await deps.trialOf(who.user.id); } catch { return reply(req, { error: 'unavailable' }, 502); }
  if (!trial) {
    // no brokerage trial: the person's own 10-report trial, by the email they PROVED they own (an unconfirmed email is never matched)
    if (deps.zipTrialOf && who.user.confirmed === true) {
      let own: ZipTrial | null;
      try { own = await deps.zipTrialOf(who.user.email); } catch { return reply(req, { error: 'unavailable' }, 502); }
      if (own) return { kind: 'zip_trial', trial: own };
    }
  }
  if (!trial) return reply(req, { error: 'forbidden' }, 403);
  const standing = trialStanding(trial);
  if (standing !== 'active' && standing !== 'complete') return reply(req, { error: 'forbidden' }, 403);
  return { kind: 'trial', userId: who.user.id, trial, complete: standing === 'complete' };
}

// ── ANY SIGNED-IN PERSON (build step 5c): the trial function's gate ──────────────────────────────────────────────────────────────
//
// Joining a trial and reading one's own trial need a real signed-in user (with an id: everything about a trial is keyed on the auth
// user, never an email), and nothing more: being signed in grants nothing, because the database answers only for that user's own
// membership. Whether they are an admin travels with them, so the page knows the report function will serve them as an admin.
export type SignedInCaller = { userId: string; admin: boolean };

export async function authorizeSignedIn(req: Request, deps: AdminGateDeps): Promise<Response | SignedInCaller> {
  const who = await identify(req, deps);
  if (who instanceof Response) return who;
  if (!who.user.id) return reply(req, { error: 'forbidden' }, 403);
  return { userId: who.user.id, admin: who.admin };
}
