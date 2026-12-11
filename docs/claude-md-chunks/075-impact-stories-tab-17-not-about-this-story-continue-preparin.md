<!-- CLAUDE.md lines 6361-6382 | piece 075-impact-stories-tab-17-not-about-this-story-continue-preparin | chunk 1 of 1 -->
## IMPACT STORIES, TAB 17: "NOT ABOUT THIS STORY — CONTINUE PREPARING" (2026-11-07)

Founder: "the article does not matter but there is no button to disregard it and continue". When Prepare (or a render)
stops on an Outdated status and the engine's check named the newer events with keys (homesignal-ingest
`currency.event_key`), the Visuals stop shows **Not about this story — continue preparing**: `hs_impact_story_currency_dismiss`
records the keys (append-only `impact_story_currency_dismissals`; only a key a failed job of this story reported), then the
page prepares again. The claim sends `story.currency_dismissed`, and the check lists those events as dismissed instead of
blocking; anything new still blocks. A stop from before keys existed offers only Prepare again. A render stopped the same way shows **Not about this story — render again** in Media review (keeps the approved pictures). The Visuals stop reads `currency` through `_hs_is_visuals` (added after a self-audit found the first version never passed it; pg 12y0). Apply order: ingest first,
then `docs/impact-stories.sql`, then the page. Tests: pg 12y1-12y4, `test/impact-stories.browser.test.mjs`.
- **The other answer (founder, 2026-11-07: "there are no buttons to give me options to do something").** Beside every
  "Not about this story" button, **Update the story with this news** → `hs_impact_story_currency_update(story, keys)` (the
  same key check): one research line note on path `main.status` naming the news (no second while one is open or with
  Claude), then Fix (plan → you confirm → work; homesignal-ingest `impact/fixes/FIXES.md` says what that path means). The
  top box of a render stopped this way (`media.blocked`, same job) offers both buttons instead of "Something went wrong /
  Retry". Tests: pg 12x1-12x5, browser "update the story" / "render stopped on keyed newer news".
- **The script check's news gets the same two buttons (2026-11-09, founder: "i do not understand what it needs from me").**
  The narrative was "Blocked" by news the generate/validate check found (`version.validation.currency.events`), and the page only
  said "Fix the script first". Both functions now look keys up through `_hs_is_currency_event` (a failed job's result, else the
  current version's check), and "Your next step" names the news with **Update the story with this news** and **Not about this
  story** (sets it aside, then requests a `validate` job). Applied 2026-11-09 (migration
  `impact_story_currency_event_from_script_check`, bodies md5-equal to the file). Tests: pg 12w1-12w3, browser "script news".

<!-- END chunk 1 of 1 of piece 075-impact-stories-tab-17-not-about-this-story-continue-preparin | last chunk of this piece -->
