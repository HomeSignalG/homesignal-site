// trial-admin — the founder's trial-request function. Wiring only: logic is handler.ts, reads are data.ts. JWT verification stays ON
// (supabase/config.toml) and the handler additionally requires an allow-listed admin (the anon key passes the gateway on its own).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { makeDeps } from './data.ts';
import { makeHandler } from './handler.ts';
import { withSafeLog } from '../_shared/safe-log.ts';
import { TRIAL_ORIGIN } from '../_shared/trial-mail.ts';

const cfg = {
  url: Deno.env.get('SUPABASE_URL') ?? '',
  serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  resendKey: Deno.env.get('RESEND_API_KEY') ?? '',
  adminEmail: Deno.env.get('TRIAL_ADMIN_EMAIL') ?? 'hello@homesignal.net',
  origin: TRIAL_ORIGIN,
};

Deno.serve(withSafeLog('trial-admin', makeHandler(makeDeps(cfg, (input, init) => fetch(input, init))), (line) => console.log(line), () => Date.now()));
