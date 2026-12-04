# Publications implementation plan

Status is tracked in the [online progress page](https://chatgpt.com/space/page_dc4728197ee08191a7fa97138d8e7d92). This file records the current working plan and must be updated as evidence changes. Do not mark a milestone complete from code presence alone: record the check that passed.

## Goal

Support multiple publications per account while preserving existing single-author Letterpad sites. A publication owns its site identity, slug, domain and settings; its owner and other members remain writer accounts. Public post bylines must come from each post's author. Publication name and `settings.site_title` are site branding.

## Workstreams and checks

| Workstream                 | Contract                                                                                                                                                                                                                                                                  | Evidence required before marking complete                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data model                 | Publication and membership relations, owner membership, provider migrations for SQLite, PostgreSQL and MySQL.                                                                                                                                                             | Prisma validation and migration checks against all supported providers; upgrade path reviewed.                                                      |
| Tenant context and GraphQL | Resolve the active publication from the request host/identifier, with explicit publication selection for authenticated admin requests. Public API exposes publication identity and associates posts with their publication.                                               | Resolver tests cover host selection, unknown hosts, explicit selection and authorization boundaries; schema/codegen and API tests pass.             |
| Admin flows                | Create/manage publications, manage members, accept invitations, select the active publication, and keep post actions scoped to it.                                                                                                                                        | UI and API flow tests, including unauthorized and expired/invalid invite cases.                                                                     |
| Client and SDK             | Keep `me` as the writer/owner identity; expose publication separately. Brand sites from publication/settings, render post bylines from `post.author`, and use publication URLs for canonical, feed and sitemap routes. Themes continue to accept their established props. | SDK/client tests cover distinct owner and writer, publication URL routing, and missing-publication compatibility; typecheck and client checks pass. |
| Preview                    | Build admin and client preview images for ARM64 with SQLite and isolated preview storage/configuration. Do not run these builds on the Pi.                                                                                                                                | Workflow run and isolated preview smoke evidence, including tenant selection, a publication post, feed, sitemap and invite flow.                    |

## Sequencing

1. Establish and validate the schema and migrations.
2. Implement request context and GraphQL publication/post behavior.
3. Finish admin selection, membership and invitation flows against that API.
4. Finish client and SDK integration against the agreed schema.
5. Build and smoke-test only the isolated SQLite preview; review compatibility and remaining provider migration evidence before release.

Changes in this shared checkout can land concurrently. Check the handoff and online progress page before changing files outside the assigned workstream.
