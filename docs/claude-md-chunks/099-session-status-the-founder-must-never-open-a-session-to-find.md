<!-- CLAUDE.md lines 6921-6942 | piece 099-session-status-the-founder-must-never-open-a-session-to-find | chunk 1 of 1 -->
## SESSION STATUS: THE FOUNDER MUST NEVER OPEN A SESSION TO FIND OUT WHETHER IT NEEDS THEM ⚖️ FOUNDER (2026-11-11)

"i have no idea when i have to look at a session because you need me or stopped and need a prompt to continue."
Every session says, in two places, whether it needs the founder. Same rule in homesignal-ingest CLAUDE.md.
1. **Work until everything asked is done.** The founder never types "keep going". Do not stop to ask permission to continue, to
   report progress, or because a step is long. A turn ends only when all of the work is done, or it is waiting on an event that
   wakes the session by itself (a PR check, a run, a scheduled wake), or one of the two states below.
2. **Never rename or retitle the session (founder, 2026-11-12: "stop changing session names").** Do not call
   `set_session_title`, and do not add color dots, state prefixes or any other title change. The session title is the
   founder's. The state is carried by item 3 (first line of the final message) and item 4 (push notification) only.
3. **First line of every final message** is exactly one of `NEEDS YOU: <what, one line>`, `STUCK: <blocker, one line>` or
   `NO ACTION NEEDED: <state>`.
4. **Push notification** (`PushNotification`) only when the state becomes NEEDS YOU or STUCK, one line leading with what to do.
   Never for routine progress, CI waits or completion that needs nothing.
5. **A turn never ends idle.** WORKING names the event that wakes it. NEEDS YOU names the question. STUCK names the blocker.
   "Stopped, waiting for a prompt" is not a state.
6. **A question in prose is a NEEDS YOU.** If the final message asks the founder anything, its first line is `NEEDS YOU`. The app
   cannot see this (its summary may say nothing is needed), so the session must say it. Never end a message with a question under
   `NO ACTION NEEDED`.
7. **Backstop, not a substitute.** Any founder-run routine that re-colors titles is the founder's own; sessions never set titles.
   It cannot know that a question was asked, so it never replaces rule 6.

<!-- END chunk 1 of 1 of piece 099-session-status-the-founder-must-never-open-a-session-to-find | last chunk of this piece -->
