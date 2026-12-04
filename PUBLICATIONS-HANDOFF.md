# Publications implementation handoff

Reviewed 5 December 2026. [Progress tracker](https://chatgpt.com/space/page_dc4728197ee08191a7fa97138d8e7d92) · [Draft PR 807](https://github.com/letterpad/letterpad/pull/807).

## Workspace and deployment

- Repository: `/home/abhishek.saha/letterpad-publications`, branch `dev/publications`, based on master `322c25b5`.
- Both preview applications run image commit `6a7f880f832b9ca3c0e074dc2d111a6cf648f3c8`.
- [Remote validation and ARM64 builds passed](https://github.com/letterpad/letterpad/actions/runs/47432450567). Build applications only in GitHub Actions; the Pi runs the resulting preview images.
- Production is unchanged. PR remains a draft. Do not merge or promote without the user's review.
- Admin: https://hostel-ann-developed-initial.trycloudflare.com/preview-demo
- Public site: https://vehicle-berry-thu-stopped.trycloudflare.com
- Demo email inbox: https://hostel-ann-developed-initial.trycloudflare.com/demo-inbox/
- Temporary Cloudflare tunnel addresses can change if the tunnel containers are recreated.

## Trying the preview

Use `owner@example.test`, `writer@example.test`, or `reader@example.test`. Sign-in uses email links: after “Check email,” open the demo inbox and follow the newest link for that address. No message goes to a real mailbox. Only fictional `@example.test` accounts may sign in to this preview.

The owner and writer belong to **The Demo Review**. The reader has no publication. Two published stories demonstrate distinct owner/writer bylines. The preview-only client query `?publication=<id>` selects another publication and persists an HttpOnly selection cookie; production ignores this override.

## Implemented

- Additive publication, owner/writer membership, invitation models and provider migrations; repeatable legacy backfill while retaining legacy columns and author bylines.
- Shared publication context, scoped GraphQL/REST, owner/writer permissions, scoped uploads, subscribers, analytics, scheduled publishing and MCP paths.
- Create-publication/reader onboarding, publication list/switching, owner team management and invitation acceptance.
- Invitations require verified matching email, expire after seven days, become unusable after acceptance and are invalidated on resend.
- Signed draft previews recheck membership; public draft IDs are denied. Removed writers lose private/write access while retained published posts keep their bylines.
- Client/SDK publication identity, site branding, canonical links and correct per-post author attribution.
- Reader login redirect regression fixed. Invalid explicit publication selectors now fail closed for writes instead of falling back to another permitted publication.

## Verification evidence

- Remote checks validate SQLite/MySQL/PostgreSQL Prisma schemas, apply SQLite migrations, and run Node/UI/SQLite integration regressions. Both admin/client images build successfully.
- All 33 SQLite migrations applied in the isolated runtime. Application recreation preserved preview data.
- Live Chromium checks passed owner, writer and reader sign-in; registration choice; role-appropriate navigation; owner/writer draft isolation; public draft denial; branded homepage; and both story bylines. Screenshots are in the runtime directory.
- Live API checks passed new-account registration without an automatic site, invitation resend/one-time acceptance, writer team/page/settings/other-publication restrictions, valid writer creation, owner edits retaining authorship, publishing, signed preview, immediate removal enforcement and retained published content.
- Feed and sitemap contain both fictional published posts with the client host and correct paths; feed authors differ correctly. Both preview origins send `X-Robots-Tag: noindex, nofollow`.
- Browser checks captured no uncaught page errors. Google Tag Manager requests failed with SSL errors in this environment; the client favicon returned 404. Core acceptance checks passed despite these asset errors.

## Runtime operations

Compose is `integrations/publications-preview/compose.yaml`, project `letterpad-publications-preview`. Runtime files are under `/home/abhishek.saha/letterpad-publications-runtime`. `preview.env` contains secrets and image refs: never print or commit it. The SQLite database, uploads and Mailpit use dedicated persistent volumes and no production credentials. Caddy exposes the local inbox under `/demo-inbox/`. The temporary publication diagnostic response header has been removed.

`browser-smoke.cjs` and `api-smoke.cjs` in the runtime directory use installed Playwright with `/usr/bin/chromium`. Required environment: `ADMIN_URL`, `CLIENT_URL`, `OWNER_EMAIL`, `WRITER_EMAIL`, `READER_EMAIL`. For seeded client assertions also set `PUBLICATION_TITLE='The Demo Review'`, `WELCOME_STORY_TITLE='A publication with more than one voice'`, `WRITER_STORY_TITLE='A story from the invited writer'`, `OWNER_BYLINE_NAME='Demo Publisher'`, `WRITER_BYLINE_NAME='Demo Writer'`. Run the full API script without `SMOKE_DRAFT_ONLY`. Tests use additional fictional accounts and temporary publications; they do not touch production.

## Remaining before production approval

1. Execute actual PostgreSQL and MySQL migrations and legacy backfill rehearsals on disposable databases; schema validation and SQLite evidence alone do not prove provider compatibility.
2. Rehearse the confirmed production database upgrade and recovery, preserving team writes and representative URLs. Do not point reset/seed integration scripts at production.
3. Exercise Google/GitHub authentication and invitation callbacks with properly configured preview OAuth providers; email login is the live verified method.
4. Complete broader jobs, subscriber delivery, MCP-session, publication-switch/cache and theme compatibility acceptance against the deployment configuration. Focused regression tests are present, but not every external integration was exercised live.
5. Resolve/review existing full-project typecheck diagnostics; do not describe the repository-wide typecheck as clean.
6. User reviews the demo and migration evidence before any production change.

P5 discovery/publication pages and P6 theme-wide redesign/legacy cleanup remain deferred. Ownership transfer, custom roles, approval workflows and per-seat billing are outside the MVP.
