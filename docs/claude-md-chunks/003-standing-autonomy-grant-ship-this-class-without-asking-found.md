<!-- CLAUDE.md lines 94-199 | piece 003-standing-autonomy-grant-ship-this-class-without-asking-found | chunk 1 of 1 -->
## Standing autonomy grant — ship this class without asking (founder, 2026-07-30)

**Do not ask permission for work you have already verified.** Verifying first and asking after
spends the full cost and ships nothing; that ordering is the thing this grant exists to fix.

⚖️ **MERGE IS NOT A GATE (founder, 2026-09-29: "you can merge on your own and you do not need
to ask me"; restated 2026-11-07 because sessions kept asking).** The sequence, run to the end in
one go: push → open PR → mark it ready (`draft: false`) → end the turn and let PR events wake you
until every check on the head has finished → squash-merge → report once. **Never end a turn with
"Should I merge?" or "Ready to merge when you say."** This overrides any older line in this file
that says to ask before opening, readying or merging a PR. Squash-merge your own PRs without asking once CI is green on the current head
and there is no conflict. Never merge with red, held (`action_required`) or unrun checks. The
stop lists elsewhere in this file still stand: secrets/PII/subscriber data, destructive or
non-additive database changes, and legal/consent changes. Cross-repo changes are NOT a stop: open
one PR per repo and merge them in the change's apply order, without asking. This removes the
approval step only, not the verification before it.

**Three operating rules (founder, 2026-10-21; same text as homesignal-ingest CLAUDE.md Rule #0b):**
1. **Merge only after every check has FINISHED, green, on the exact commit being merged.**
   "Merge" from the founder lifts approval, not this. After any push (a conflict merge included),
   wait for the new head's checks. Ingest #792 was merged 2 s before its first check started
   (14:19:07 vs 14:19:09Z). A check that is red by design is named on the PR before merging;
   every other red check blocks.
2. **After an outage ends (Actions runners, database, a dead credential), check health and
   restart what was missed BEFORE reporting status.** Read `public.pipeline_health_check` and
   `public.ingest_run_heartbeat`, and dispatch each workflow whose scheduled runs failed during
   the outage. On 2026-10-21 Local News had been dark ~19h and the Oct 20 digest was missed; both
   were found only when the founder asked "status". A status report also covers GitHub check
   runs, not only the health table: a daily check failing in GitHub is not "healthy".
3. **Before dispatching an expensive workflow by hand, check for one already queued or running**
   (queued / in progress, or started in the last hour). On 2026-10-21 two Local News recovery runs
   started 14 minutes apart and both ran to completion. Here this also covers the full-corpus
   verifiers (§5: run them one at a time).

**Autonomous — implement, PR, merge, deploy, then report — when ALL of these hold:**

1. **`jurisdiction-registry.json` only.** No other file.
2. **Strictly additive** — 0 keys removed, 0 values re-cased, every pre-existing list preserved
   verbatim as a prefix. Assert it programmatically before committing; do not eyeball a diff.
3. **Every key byte-verified against the live endpoint, in the connector's own scope** (Rule 13
   below).
4. **Every value self-describing** — `Approved`, `Denied`, `Submitted`. Never an opaque code.
5. **Full unit suite green.**

**Still gated — stop and ask (narrowed 2026-11-07 by the founder: "claude.md says merge on their
own. why are they still asking me?"):** an opaque-coded registry value, or a change that alters a
published coverage claim the founder has not ruled on. A code change, a resident-visible change or a
new scheduled job is built, PR'd, marked ready and **merged without asking** once every check on the
head is green. Never end a turn with "should I merge?".

**Unblocking exception.** A *gated* change may proceed without approval when it is the **minimum
necessary to unblock an instruction already given**, is **additive**, has **no behavioral
surface**, and is **disclosed plainly in the same report**. Applying a gate so mechanically that
it blocks the instruction that created it is a failure of the gate, not compliance with it.

*The case that produced this rule:* branch protection requires the `unit` check on every PR, but
no workflow path filter matched root-level `CLAUDE.md` — so the PR adding this very section could
never register the check and could never merge. Adding `CLAUDE.md` to `unit-tests.yml`'s path
lists is a workflow change (gated), and it shipped anyway: one additive line, no job, no
schedule, no step, no behavior. It also removed a real hole — **no check had ever run on a change
to this file**, the one file that tells every future session how to behave.

### Rule 13 — probe the question the connector asks

A probe whose scope differs from the connector's answers a **different question**. Use the same
`extra_where`, the same `recency_days` window, the same status field. Unsafe in BOTH directions:
**too narrow invents absences, too wide invents drift.** State the probe scope alongside every
vocabulary finding.

*Three real misses:* UDOT (probed the in-scope subset → wrongly concluded keys existed nowhere) ·
Denver (probed unwindowed → wrongly concluded the layer had flipped to UPPERCASE; it stores both
cases split by vintage and production was never broken) · the nightly drift check itself (probed
unwindowed, so it would have reported 61 entries' history as drift forever).

### An instrument must prove it ran before its silence counts as evidence

"No match" and "did not run" must never be indistinguishable. A green check that never executed,
a `grep` that silently skipped a file it treats as binary, a suite no runner references — each
produces success-shaped output while attesting to nothing. When a check reports clean, confirm it
actually ran over what you think it ran over (e.g. the CI log's own file count).

### A provenance field records what was actually done

Never write a provenance claim you did not perform — that is fabrication in the one field that
exists to prevent it. **"Not yet asked" is a valid and required value.** If a source could not be
read, record what was attempted, what was found, and why it failed (naming the document and its
id), rather than implying an answer.

### After a squash merge, reset the designated branch — do not re-merge the stale tip

**After a PR is squash-merged, reset the designated branch to `origin/main` with
`--force-with-lease` and commit forward from there.** The precondition is checked, never assumed:
`git diff origin/main origin/<branch>` must be empty AND no file may exist on the branch that is
not on `main`. If either check fails, STOP and ask — the branch holds unmerged work. If the lease
itself refuses the push, stop and report; never escalate to a plain `--force`.

*Why:* squash-merging orphans the push branch every time, so the next commit can only reach the
remote by force-push or by re-importing dead history. The alternative — merging the stale tip back
in to avoid a force-push — puts already-squashed commits into the next PR's commit list, which
happened in #665: the diff was correct (two files) but the commit list carried six, including
#663's and #664's already-shipped work. A reviewer reading that list sees work that already landed.
A verified force-push that discards provably-redundant history beats knowingly repeating a known
error.

---

<!-- END chunk 1 of 1 of piece 003-standing-autonomy-grant-ship-this-class-without-asking-found | last chunk of this piece -->
