<!-- CLAUDE.md lines 647-745 | piece 012-supabase-access-is-standing-do-not-ask-for-permission-founde | chunk 2 of 2 -->
1. **"Start on ONE repo and the Supabase prompts stop."** The docs state that a one-repo
   session READS the project settings file. They do **not** state that the prompts stop —
   that conclusion also needs claim 3 below. The caveat #1269 wrote (*"⚠️ HYPOTHESIS, not
   measured"*) was lifted on a documented PREMISE plus an INFERENCE, which is not the same as
   measuring the outcome. **The first one-repo session is the test**: if it still prompts for
   `mcp__Supabase__execute_sql`, this whole remedy ordering is wrong.
2. **"A later `add_repo` does not unload rules already in effect."** Plausible — settings load
   at startup — and **never verified**. It is the load-bearing half of "both repos AND no
   prompts", so if it is false, the remedy gives one repo, not two.
3. **"The classifier does not override a loaded allow rule."** Taken from the documented
   decision order ("allow rules resolve immediately", four listed exceptions). #1269
   deliberately recorded this as **UNKNOWN**; closing it from a vendor doc rather than an
   observation is a weaker settlement than the word "ANSWERED" below implies.

🔑 **THE SHAPE OF THE ERROR, because it is the one this section already exists to correct:**
#1269's fault was recording a plausible cause as measured. Correcting it with three
plausible *remedies* stated as documented fact is the same fault one step along. **Say which
of the two you have** — a quote from a vendor doc, or a run you watched.

- ✅ **Remedy 3 IS THE DOCUMENTED BEHAVIOUR, NOT A HYPOTHESIS.** *"**Shared project
  settings** (`.claude/settings.json`): **read in a session with one repository**, because
  the file is part of the clone and the session starts inside it. … A session with several
  repositories starts above the clones, so … it loads only the plugins and marketplaces the
  file declares, **not permission rules**, hooks, `env`, or other keys."* The ⚠️ HYPOTHESIS
  caveat below is lifted — it is the one remedy that works, and it was ranked last.
- 🔑 **`defaultMode` IS NOT THE LOAD-BEARING KEY IN THOSE FILES — `permissions.allow` IS.**
  *"Cloud sessions don't honor `defaultMode: \"bypassPermissions\"` or `\"dontAsk\"` from your
  settings files, so a repository's checked-in settings can't start a cloud session in
  bypass-permissions mode. **The setting is ignored silently.**"* So the `defaultMode` line
  both repos ship has never done anything in a cloud session, in **any** session shape — not
  merely in the two-repo one. The opening paragraph of this section credits it; read that
  paragraph as the allow-list alone.

✅ **THE UNKNOWN THIS SECTION LEAVES OPEN IS ANSWERED — in auto mode, a loaded allow rule
DOES govern.** *"Each action goes through a fixed decision order. The first matching step
wins: 1. Actions matching your allow, ask, or deny rules **resolve immediately**"* — ahead of
the classifier, with four listed exceptions (protected-path writes and critical-path `rm`;
`requiresUserInteraction` MCP tools and org-`ask` connector tools; shell commands carrying
per-command allowed domains; ask rules matching on command content). `mcp__Supabase__*` is
none of them. So the retraction below is **right** that the ~8 denials were fully explained
by "nothing was loaded", and the question it correctly refused to answer now has a documented
answer: **the classifier does not override a loaded allow rule.** Auto mode is the intended
cloud mode; leave it selected.

⚖️ **THE OPERATIONAL RULE, replacing the ranking below: OPEN THE SESSION ON ONE REPO, THEN
`add_repo` THE OTHER.** Start on `homesignal-site` alone → cwd IS the repo → its
`permissions.allow` loads → Supabase stops prompting → then attach `homesignal-ingest`
mid-session. **Rules already in effect are not unloaded by a later `add_repo`**, so "both
repos AND no prompts" is reachable; attaching both AT CREATION is what forfeits it.

⛔ **Two further measured non-fixes, so neither is retried:** widening `permissions.allow`
(the `mcp__Supabase__*` wildcard AND `execute_sql` by name are already present — an unloaded
file cannot be repaired by adding to it), and asking Claude to write a settings file (the
auto-mode classifier refuses it as `[Self-Modification]`, which is correct and must not be
worked around).

*(Retained below as the dated receipt of the first ranking. **Do not follow items 1 and 2.**)*

**The three remedies, in order of durability:**
1. **Environment setup script (the only durable one).** Have the environment write
   `$HOME/.claude/settings.json` at container start with `defaultMode: bypassPermissions`
   and `mcp__Supabase__*`. This is configured in the Claude Code **environment** settings —
   not in either repo — and is the only fix that survives every session shape.
2. **Permission mode.** The dropdown at the bottom of the web-UI input box shows the mode.
   Set it to **Bypass permissions**. This works regardless of whether settings loaded, and
   only the founder can do it. A committed file cannot flip a running session (§3 Step 0).
3. **Start the session inside ONE repo**, so the cwd IS the repo and its settings load.
   ⚠️ **HYPOTHESIS, not measured** — a session cannot read another session's cwd. Confirm by
   observing whether single-repo sessions prompt, before relying on it.

🛑 **RETRACTED 2026-09-21, same day, and retained because the reasoning error is the lesson.**
An earlier version of this rule asserted, as *measured*, that *"Auto mode runs a separate
classifier that `permissions.allow` does not govern,"* citing ~8 denials reading *"denied by
the Claude Code auto mode classifier"* — including on a plain `git push` and a plain
`git diff --stat`. **The denials are real; the inference was unsound.** That session had
**zero** allow rules loaded (above), so the refusals are fully explained by "nothing allowed
them" and are evidence about the classifier-versus-allow-list question **only if you already
assume the settings loaded**. Two candidate causes, evidence for one, and the conflation
shipped as fact — claims rule 5, in the "plausible non-zero" direction. **Whether the
classifier can override an allow rule is UNKNOWN and must not be restated as known.**

⛔ **THIS WIDENS NOTHING ELSE, and the exclusions are the point:**
- **§4's key rule is UNCHANGED.** A file that ships still carries the public **anon key**
  only; RLS and `SECURITY DEFINER` functions remain the gate, and a service-role key never
  reaches the browser.
- **A destructive database change is still gated** — dropping or truncating a table, deleting
  rows at scale, a migration that is not additive. Holding the tool is not authorization for
  the act.
- **Subscriber data and PII are still never exposed**, and the §3 / §7 stop lists stand as
  written (schema changes beyond what exists, a same-level systematic ZIP collision, a legal
  or consent change).
- The autonomy envelope in the standing grant above is unchanged: this rule removes a
  PROMPT, it does not promote a gated change to an autonomous one.

**The rule is about the PROMPT, not the JUDGEMENT:** reach for Supabase without asking, then
apply the same discipline to what you do with it.

---

<!-- END chunk 2 of 2 of piece 012-supabase-access-is-standing-do-not-ask-for-permission-founde | last chunk of this piece -->
