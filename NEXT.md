# Next

Last updated: 2026-12-06.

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

4. **Check the repo picker by hand.** PR #39 (`refactor/repo-list-derivation`, merged
   2026-12-06) moves the list building and
   the search-or-not rule out of `RepoSelector` into pure functions in
   `src/components/repoList.ts`, and derives each item's index from its position instead
   of a counter mutated during render (crossroads case `20261202-102822-82e2b4`, open
   track). Unit tests pass. What's left: with a few recent repos, open the picker, filter,
   and check that arrow keys, hover and Enter highlight and select the right item in both
   sections. Known gaps it leaves: search errors are still swallowed, and in-flight
   requests are not aborted (the catalog track's AbortController proposal in that case).

5. **Move the remaining GitHub calls to `request()`.** PR #40 (merged 2026-12-06) routed
   `GitHubAPI.fetchAll` in `src/api/github.ts` through the shared `request()`, so a failed
   page now rejects with `GitHubError` (crossroads case `20261202-130819-fabbe9`).
   PR #43 (merged 2026-12-06) did the same for `searchIssues` and takes its paging and
   sort as a `SearchOptions` object (crossroads case `20261206-185242-696da3`, open
   track); a failed search now shows
   `GitHub GET /search/issues?... 422: ...` in the widget instead of `GitHub API 422: ...`.
   `getUserRepos`, `searchRepos`, `getViewer`, `createIssue`, `updateIssue` and
   `verifyAccess` still call `fetch` directly and throw a plain `Error`; each can move the
   same way.

6. **Check the board-load guard by hand.** PR #45 (merged 2026-12-06) makes `loadBoard`
   in `src/App.tsx` write the board only if it is still the latest load (a `loadSeq`
   ref, also bumped by "Back to dashboard" and "Disconnect"), builds the milestone map
   with `Object.fromEntries`, and narrows caught errors with `instanceof Error` in
   `loadBoard` and `failed()` (crossroads case `20261206-191142-bc8b2d`, open track).
   Unit tests pass, but no test covers `App`. What's left: throttle the network, switch
   from repo A to repo B, and confirm the board shows B; disconnect during a load and
   confirm the board stays empty and the spinner clears. Known gaps it leaves:
   `loadBoard` is still a closure in `App` with no unit test (a `useBoard` hook would
   fix that), and other `(err as Error).message` casts remain in PushModal,
   RepoSelector and nightshift.

7. **Check the pinned-repos store by hand.** PR #47 (merged 2026-12-06) replaces the
   module-level listener Set in `src/storage/pinnedRepos.ts` with
   `createPinnedRepos(storage)`, created once in `src/main.tsx` and passed down through
   `PinnedReposProvider` in `src/storage/usePinnedRepos.ts` (crossroads case
   `20261206-192348-ac0b0f`, catalog track, Owned state). Unit tests pass. What's left:
   pin a repo from the repo picker and unpin it from the sidebar, and confirm the
   dashboard follows both. Known gaps it leaves: `setItem` failures still escape to the
   click handlers, and a throwing listener still stops the ones after it; decide that
   once for all three `localStorage` writers (pinnedRepos, widgetCache, RepoSelector
   recents).

Waiting on Mikael: nothing beyond the hand checks in steps 2 to 4, 6 and 7. (#23 and #28 were edited on 2026-11-30
to read run logs from `nightshift/log` and to ignore dry-run logs.)
