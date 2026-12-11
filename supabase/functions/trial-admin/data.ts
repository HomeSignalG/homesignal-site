// trial-admin — the real reads and sends, built from an INJECTED fetch and config.
import type { Deps } from './handler.ts';
import { DataUnavailable, makeServiceReads } from '../_shared/service-rest.ts';
import type { FetchFn } from '../_shared/service-rest.ts';
import { makeTrialReads } from '../_shared/trial-request.ts';
import { makeTrialMailer } from '../_shared/trial-mail.ts';

export type Config = { url: string; serviceKey: string; resendKey: string; adminEmail: string; origin: string };

export function makeDeps(cfg: Config, fetchFn: FetchFn): Deps {
  const { rest, rpc, authenticate, isAdmin } = makeServiceReads(cfg, fetchFn);
  const t = makeTrialReads(rpc);
  return {
    authenticate, isAdmin,
    list: t.list, decide: t.decide, issueLink: t.issueLink,
    send: makeTrialMailer(fetchFn, cfg.resendKey, cfg.adminEmail),
    // the trial's size is the database's one setting (public.trial_config); the email says what the database says
    reportCount: async () => {
      const rows = await rest<{ int_value: number }>('trial_config?select=int_value&key=eq.reports_per_trial');
      if (rows.length !== 1 || !Number.isInteger(rows[0].int_value)) throw new DataUnavailable('trial_config');
      return rows[0].int_value;
    },
    // the token rides in the URL FRAGMENT: a fragment is never sent to a server, so it is not in any access log
    accessUrl: (token) => cfg.origin.replace(/\/+$/, '') + '/trial-access.html#token=' + token,
    now: () => new Date(),
  };
}
