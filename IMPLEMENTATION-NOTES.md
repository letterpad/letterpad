# Letterpad discovery polish

Story cards use the post’s own cover when present. The lead, list rows, and popular rail reserve cover space at each breakpoint. Missing covers and image errors reveal CSS artwork selected by a hash of the post ID. The artwork and the empty image alt text keep the story title as the accessible label. The lead image is eager, and list and rail images are lazy.

The homepage keeps the newsroom pick and its existing validation. A lead story appears once, and the popular rail excludes the lead and visible latest stories. The rail can show one to three qualified popular stories, with the existing engagement and quality criteria and one story per author. An empty rail offers a link to Topics. The latest cursor still follows chronological order.

The post update service stores `reading_time` as a string containing the number of minutes, calculated from word count at 200 words per minute. Legacy and seeded records can include a unit such as `5 mins`, and GraphQL `stats.reading_time` can also return a unit. Discovery, topic cards, and search results use the same formatter for `N min read`. Missing, zero, and invalid values yield no label.

The public `/about` page describes independent writing, discovery, and open-source participation. It uses the editorial frame with a main landmark, a single page heading, and current-page navigation. Both public navigation and footer variants link to it.

## Regression outcomes

Commands ran from `apps/admin` unless the table says otherwise.

| Check | Exact outcome |
| --- | --- |
| `bun run test --selectProjects discovery --verbose` before implementation | Exit 1. Two suites failed with 14 failing tests and 3 passing tests. Failures covered shared cover slots, branded artwork, image errors before and after hydration, eligibility and duplicate stories, reading-time formatting, and the About route and links. |
| Same command after implementation | Exit 0. Both suites passed all 17 tests. |
| Same command after adding search, topic navigation, analytics, and ranking preservation coverage | Exit 0. Both suites passed all 20 tests. Zero snapshots. |
| `bun run test --listTests` | Exit 0. Listed both discovery suites and four integration suites. The integration setup reads a test environment file, force-resets SQLite, and seeds it. Those suites were listed only. |
| `NEXT_PUBLIC_ROOT_URL=https://letterpad.example NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production node --preserve-symlinks --preserve-symlinks-main ../../node_modules/next/dist/bin/next lint` | Exit 0. 38 warnings across the admin app. Zero warnings or errors in the changed files. The Node flags support the local cache’s symlink layout. |
| `bun run typecheck --noEmit` | Exit 2. 46 TypeScript diagnostics. The same 46 diagnostics appeared on an exported copy of branch HEAD with the same dependencies and generated SQLite declarations. The diagnostic diff was empty. |
| `git diff --check` from the repository root | Exit 0. |

The package registry was unreachable, so dependencies came from the existing local cache. Verification used local workspace library outputs and SQLite Prisma declarations generated from the checked-in schema without a database connection.

## Remaining browser verification

Chromium could not launch in the managed sandbox. The first probe exited 133 when `setsockopt` was denied, and the second exited 134 when `shutdown` was denied. Rendered React tests exercised both image failure paths, including a failure detected on hydration.

- Check Discover, a topic page, and About at 320 px, 375 px, tablet, and desktop widths in light and dark mode. Confirm equal cover slots within each card placement, expected cropping, and navigation without horizontal overflow.
- On Discover, spot-check a real remote cover, a coverless story, and a failed cover request. Confirm that the artwork appears without shifting the card and that the story title remains the link’s accessible name.
- Navigate to About using the header and footer, verify keyboard focus and the active link, and spot-check search, topic navigation, older stories, and homepage analytics with browser tooling.
