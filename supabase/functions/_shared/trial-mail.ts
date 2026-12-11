// Sends one trial email (plain text, with an escaped HTML twin) through the one mail adapter (_shared/email-send.ts). Shared by trial-request and
// trial-admin so the From address, the Reply-To and the idempotency rule have one definition.
import { sendEmail } from './email-send.ts';
import type { FetchFn } from './service-rest.ts';
import type { Mail } from './trial-request.ts';
import { sha256Hex } from './trial-request.ts';
import { WATCH_FROM, WATCH_OPEN_URL, WATCH_REPLY_TO } from './watch-email.ts';

/** The site's public origin, taken from the brand-derived address the watch email already links to (never typed here). */
export const TRIAL_ORIGIN = new URL(WATCH_OPEN_URL).origin;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Plain text becomes paragraphs; a bare https link becomes a link. Everything else is escaped text. */
function htmlOf(text: string): string {
  return text.split(/\n{2,}/).map((p) => '<p>' + esc(p).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, '<br>') + '</p>').join('');
}

export function makeTrialMailer(fetchFn: FetchFn, resendKey: string, replyFallback: string) {
  return async (to: string, mail: Mail, key: string): Promise<void> => {
    await sendEmail(fetchFn, resendKey, {
      from: WATCH_FROM, to, subject: mail.subject, text: mail.text, html: htmlOf(mail.text), reply_to: WATCH_REPLY_TO ?? replyFallback,
    }, 'trial-' + (await sha256Hex(key)));
  };
}
