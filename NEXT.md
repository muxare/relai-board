# Next

Last updated: 2026-12-02.

The full picture is in `docs/status-2026-11-29.md` ("Resume here" and "Decisions for the
runner"). The night-shift work follows the order approved on 2026-11-23 and is now at
step 5, the runner.

1. **Run #19 as a dry run.** #18 and #20 were closed by PR #36 on 2026-11-30, and
   `nightshift/RUNNER.md` is on `master`. #19 creates the scheduled task (nightly around
   01:20 Europe/Stockholm, prompt "Follow nightshift/RUNNER.md in muxare/relai-board")
   with `DRY_RUN=1`. Its log, `nightshift/runs/YYYY-MM-DD-dry-run.md` on `nightshift/log`,
   is reviewed before the flag is removed. The labels do not exist in any repo yet, so run
   the dashboard's label sync (#12) and create A1–A3 by hand first.
2. **Check the sync modal by hand.** PR #34 (merged 2026-11-30) split `startPush` into
   `src/components/pushPlan.ts` and a thin shell. Unit tests cover the logic, but nobody
   has yet pushed one modified issue and one new issue against a real repository to
   confirm the progress text and the results list are unchanged.

3. **Check the markdown import by hand, then open a PR.** Branch
   `refactor/markdown-push-plan` (PR #37, opened 2026-12-01) splits
   `handleAddFromMarkdown` in `src/App.tsx` into pure steps in `src/markdownPushPlan.ts`
   and a thin shell (crossroads case `20261130-160234-f8252d`, catalog track). Unit tests
   pass. What's left: import a two-level markdown plan into a scratch repo and confirm the
   same labels, milestones and issues are created. Known gaps it leaves: `pushAll()` still
   floats, and a failed issue create is still only logged.

4. **Review and merge the workflow-inputs parser refactor.** Branch
   `refactor/parse-workflow-inputs` (PR #38, opened 2026-12-02) restructures
   `parseWorkflowDispatchInputs` in `src/workflows/parseInputs.ts` around one
   `children()` line iterator (crossroads case `20261202-064332-1d2b13`, open track).
   One intended behaviour change: `#` comment lines inside `on:` or `workflow_dispatch:`
   no longer end the block early. Known gaps it leaves: the parser still assumes 2-space
   indentation and ignores multi-line (`|`, `>`) descriptions.

5. **Check the repo picker by hand, then commit and open a PR.** Branch
   `refactor/repo-list-derivation` (uncommitted, 2026-12-02) moves the list building and
   the search-or-not rule out of `RepoSelector` into pure functions in
   `src/components/repoList.ts`, and derives each item's index from its position instead
   of a counter mutated during render (crossroads case `20261202-102822-82e2b4`, open
   track). Unit tests pass. What's left: with a few recent repos, open the picker, filter,
   and check that arrow keys, hover and Enter highlight and select the right item in both
   sections. Known gaps it leaves: search errors are still swallowed, and in-flight
   requests are not aborted (the catalog track's AbortController proposal in that case).

Waiting on Mikael: review of the step 4 PR. (#23 and #28 were edited on 2026-11-30
to read run logs from `nightshift/log` and to ignore dry-run logs.)
