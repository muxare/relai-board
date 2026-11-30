# Next

Last updated: 2026-11-30.

The full picture is in `docs/status-2026-11-29.md` ("Resume here" and "Decisions for the
runner"). The night-shift work follows the order approved on 2026-11-23 and is now at
step 5, the runner.

1. **Merge the PR for `nightshift/RUNNER.md`** (#18 and #20, branch
   `docs/nightshift-runner`) once Mikael has reviewed it. The playbook pushes the dry-run
   log to `nightshift/log` as `YYYY-MM-DD-dry-run.md`, a deviation from #18's "without
   writing". Mikael accepted it on 2026-11-30, and a comment on #18 records it. After the
   merge, close #18 and #20 with a comment naming the PR.
2. **Run #19 as a dry run** of the runner once #18 and #20 are merged.
3. **Check the sync modal by hand.** PR #34 (merged 2026-11-30) split `startPush` into
   `src/components/pushPlan.ts` and a thin shell. Unit tests cover the logic, but nobody
   has yet pushed one modified issue and one new issue against a real repository to
   confirm the progress text and the results list are unchanged.

Waiting on Mikael: review and merge of the RUNNER.md PR. (#23 and #28 were edited on 2026-11-30
to read run logs from `nightshift/log` and to ignore dry-run logs.)
