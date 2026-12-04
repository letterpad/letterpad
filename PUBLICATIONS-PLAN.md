# Publications implementation plan

The [online tracker](https://chatgpt.com/space/page_dc4728197ee08191a7fa97138d8e7d92) is the user-facing source of progress. [Handoff](PUBLICATIONS-HANDOFF.md) records deployment and verification details. Last reviewed 5 December 2026.

## Goal and scope

Keep people as accounts and post authors. A publication owns its site, settings and content; its owner can invite writers. Each account can own one publication and join several others. Existing blogs retain their URLs, content, settings and author identities. Use the existing Prisma → services → GraphQL/REST → UI structure.

The first release is P1–P4. Discovery/publication pages (P5), theme-wide design changes and removal of transitional relations (P6) follow later. No custom roles, approval workflows, ownership transfer, publication merging or per-seat billing.

## Delivery tracker

| Task | Status | Evidence and remaining work |
| --- | --- | --- |
| P1.1 Schema and contracts | In progress | Three schemas validate; SQLite migrations and app builds pass. Actual MySQL/PostgreSQL migration execution pending. |
| P1.2 Repeatable legacy backfill | In progress | SQLite upgrade and repeated backfill regressions pass. Provider rehearsals pending. |
| P2.1 Shared publication access | Done | Live owner/writer/outsider/removed-member API tests pass, including invalid explicit selector rejection and draft privacy. |
| P2.2 Supporting publishing paths | In progress | Publishing, signed preview and scoped media/analytics/MCP regressions pass. Broader external jobs/subscriber/MCP deployment checks pending. |
| P3.1 Registration choices | In progress | Email login and reader/create-publication flows verified live. Google/GitHub callback checks pending. |
| P3.2 Invitations and switching | In progress | Live invite acceptance/resend/one-time use/removal and role UI pass. Broader multi-publication cache/switch checks remain. |
| P4.1 Client compatibility | In progress | Live homepage, distinct bylines, feed and sitemap verified. Broader existing-site/theme checks pending. |
| P4.2 Preview and rollout rehearsal | In progress | Isolated persistent SQLite demo live; remote ARM64 builds and browser/API acceptance pass. Production-engine recovery rehearsal and user review pending. |
| P5.1 Discovery cards | Not started | Deferred beyond first release; minimal compatibility links are present. |
| P5.2 Publication pages | Not started | Deferred beyond first release. |
| P6.1 All-theme identity redesign | Not started | Deferred; shared branding/byline compatibility changes are present. |
| P6.2 Legacy cleanup | Not started | Keep transitional columns and adapters until migration is proven. |

“Done” requires evidence for the entire deliverable. These are task counts, not a time estimate; the preview can be reviewed while release verification remains open.

## Review now

[Open demo](https://hostel-ann-developed-initial.trycloudflare.com/preview-demo), [public site](https://vehicle-berry-thu-stopped.trycloudflare.com), [email inbox](https://hostel-ann-developed-initial.trycloudflare.com/demo-inbox/), [draft PR](https://github.com/letterpad/letterpad/pull/807). Fictional accounts: `owner@example.test`, `writer@example.test`, `reader@example.test`. Follow the newest email link in the demo inbox after sign-in.

Images at `6a7f880f832b9ca3c0e074dc2d111a6cf648f3c8` were built in [GitHub Actions](https://github.com/letterpad/letterpad/actions/runs/47432450567). No application builds run on the Pi. Preview storage and credentials are separate; production is unchanged.

## Next implementation sequence

1. Finish migration execution and repeatable backfill/recovery evidence on disposable supported-provider databases.
2. Finish multi-publication switching/cache and configured OAuth callback acceptance.
3. Verify external publishing/supporting paths and representative existing sites/themes.
4. Present release evidence for user review. Only after explicit approval, back up and migrate production, then check counts and representative URLs.
5. Plan P5 and P6 separately after the MVP is accepted.
