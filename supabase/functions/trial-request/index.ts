// trial-request — the public "Request a 10-Report Trial" function. Wiring only: the logic is handler.ts, the reads are data.ts, the rules are
// _shared/trial-request.ts and the decisions are docs/trial-requests.sql. verify_jwt is OFF (supabase/config.toml) because the form is for
// people with no account; the handler defends itself (honeypot, Turnstile, rate limit) and `status` needs a real signed-in user.
//
// Secrets: TURNSTILE_SECRET_KEY (Cloudflare), RESEND_API_KEY (already used by the pipeline-health alert), TRIAL_ADMIN_EMAIL (who is alerted).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { makeDeps } from './data.ts';
import { makeHandler } from './handler.ts';
import { withSafeLog } from '../_shared/safe-log.ts';

const cfg = {
  url: Deno.env.get('SUPABASE_URL') ?? '',
  serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  turnstileSecret: Deno.env.get('TURNSTILE_SECRET_KEY') ?? '',
  resendKey: Deno.env.get('RESEND_API_KEY') ?? '',
  adminEmail: Deno.env.get('TRIAL_ADMIN_EMAIL') ?? 'hello@homesignal.net',
};

Deno.serve(withSafeLog('trial-request', makeHandler(makeDeps(cfg, (input, init) => fetch(input, init))), (line) => console.log(line), () => Date.now()));
