# Next

Last updated: 2026-11-30.

The full picture is in `docs/status-2026-11-29.md` ("Resume here" and "Decisions for the
runner"). The night-shift work follows the order approved on 2026-11-23 and is now at
step 5, the runner.

1. **Write `nightshift/RUNNER.md` for #18 together with #20**, on its own branch. It must
   encode the two decisions recorded on 2026-11-29. First, when an issue has "Verify with"
   and its repo has a `testCommand`, both must pass. Second, when the tier label and the
   issue's "Tier" section disagree, the runner labels the issue `night:blocked` and
   comments instead of picking it up.
2. **Run #19 as a dry run** of the runner once #18 and #20 are merged.
3. **Check the sync modal by hand.** PR #34 (merged 2026-11-30) split `startPush` into
   `src/components/pushPlan.ts` and a thin shell. Unit tests cover the logic, but nobody
   has yet pushed one modified issue and one new issue against a real repository to
   confirm the progress text and the results list are unchanged.

Waiting on Mikael: nothing at the moment.
