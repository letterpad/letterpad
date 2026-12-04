# Publications implementation handoff

Progress page: [Publications implementation](https://chatgpt.com/space/page_dc4728197ee08191a7fa97138d8e7d92)

## Workspace

- Repository: `/home/abhishek.saha/letterpad-publications`
- Branch: `dev/publications`
- Starting commit after synchronization: `322c25b5` (`fix: restore post previews on the Node deployment (#806)`)
- Do not commit from this workspace unless the coordinating agent explicitly asks.
- Do not build or deploy on the Pi. Use the isolated preview workflow/environment with SQLite.

The checkout is shared by concurrent workstreams. Read `git status --short` before editing, preserve other agents' changes, and coordinate before modifying files outside your assigned scope.

## Current observed progress

These are working-tree observations, not completed milestones:

- SQLite, PostgreSQL and MySQL Prisma schema edits and dated migration directories are present. They have not been validated or applied in this handoff.
- Admin publication and invitation pages/API routes are present as working-tree changes. End-to-end behavior and authorization have not been verified here.
- A preview workflow and compose/Caddy configuration are present. The workflow has not been run; no Pi build or deployment has been performed.
- The client/SDK work adds a typed `getPublication()` query, returns publication separately from `me` and `settings`, uses publication site URLs for post canonical/Open Graph links, uses the post's author for article metadata, and passes optional publication props to shared navigation/footer components. Navbar branding continues to use settings; its missing-description fallback now prefers publication name. Footer links to the publication when available and retains the author-profile fallback for older responses.
- Two Node regression tests for canonical URL normalization/fallback pass. No client build, typecheck, schema generation, backend test suite, provider migration validation, or preview smoke test has been run.
- Feed and sitemap publication routing depend on backend implementation and still require verification. Do not report those flows as complete.

## Agreed API target (confirm against schema before integration)

Backend coordination described `Query.publication` from active request context with `Publication { id, name, slug, owner_id, site_url }`, and `Post.publication`. The SDK query currently expects those fields. This is a coordination contract, not evidence that the checked-in GraphQL schema/resolvers are complete. Backend should confirm whether the schema and host/identifier behavior have landed before codegen or integration testing.

## Workstream boundaries

- **Backend:** Prisma/provider migrations; active-publication context; GraphQL schema/resolvers; publication-scoped posts, feed and sitemap; auth/authorization checks.
- **Admin:** publication and team management, invitation acceptance, current-publication selection, and post preview/action scoping.
- **Client/SDK:** preserve `me` as account/writer identity; expose publication separately; keep all theme props backward compatible; use settings/publication for branding and canonical links; use each post's author for bylines.
- **Preview owner:** isolated SQLite preview workflow, image build, and smoke evidence. Preview must not share production database, uploads, credentials or email delivery. Keep work off the Pi.

## Remaining verification

1. Confirm the GraphQL schema/resolvers match the agreed API and regenerate SDK types only in the isolated local dependency setup.
2. Validate migrations for all three database providers and the existing-data upgrade path.
3. Run focused backend/admin/client checks, including tests where available; record exact commands and results on the progress page.
4. Exercise different publication owner and post writer identities through site branding, bylines, canonical URLs, feed and sitemap.
5. Run the isolated SQLite preview workflow and record the URL and smoke-test evidence. Until then, preview remains unverified.
