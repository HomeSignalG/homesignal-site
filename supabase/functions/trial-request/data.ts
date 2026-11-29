// trial-request — the real reads and sends, built from an INJECTED fetch and config (no Deno global here; index.ts passes them in).
import type { Deps } from './handler.ts';
import { makeServiceReads } from '../_shared/service-rest.ts';
import type { FetchFn } from '../_shared/service-rest.ts';
import { makeTrialReads, verifyTurnstile } from '../_shared/trial-request.ts';
import { makeTrialMailer } from '../_shared/trial-mail.ts';

export type Config = { url: string; serviceKey: string; turnstileSecret: string; resendKey: string; adminEmail: string };

export function makeDeps(cfg: Config, fetchFn: FetchFn): Deps {
  const { rpc, authenticate } = makeServiceReads(cfg, fetchFn);
  const t = makeTrialReads(rpc);
  return {
    authenticate,
    turnstile: (token, ip) => verifyTurnstile(fetchFn, cfg.turnstileSecret, token, ip),
    formRateClaim: t.formRateClaim,
    submit: t.submit,
    redeem: t.redeem,
    standing: t.standing,
    send: makeTrialMailer(fetchFn, cfg.resendKey, cfg.adminEmail),
    adminEmail: cfg.adminEmail,
  };
}
