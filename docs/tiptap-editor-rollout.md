# Tiptap editor compatibility and rollout

Production builds from `master` use Tiptap with classic fallback. Manual workflow builds select `post_editor=legacy` or `post_editor=tiptap` and receive a matching `-legacy` or `-tiptap` tag suffix, separate from the tag watched by the production poller. Direct Docker builds retain the legacy default unless `LETTERPAD_POST_EDITOR=tiptap` is supplied. This change does not migrate stored posts or write during editor mount. Unsupported HTML opens in the classic editor, and the original source is retained until a user edit.

## Read-only export audit

Export posts to JSON as either an array or `{ "posts": [...] }`, with `id`, `html_draft`, and `html` string fields. Run:

```sh
node apps/admin/scripts/audit-legacy-post-json.cjs posts.json
```

The report lists each field as a **candidate** or **unsupported**, with reasons and no article bodies. A candidate has passed the deterministic markup classifier only; the report explicitly says schema verification was not performed. The command reads the export and never writes it. Do not treat this report as approval to edit or migrate posts.

A read-only production inventory on 2026-12-06 found 3,988 posts and 5,107 nonempty HTML fields. The deterministic classifier marked 3,733 fields as candidates and 1,374 unsupported. A subsequent Chromium audit waited for the actual editor creation event and verified 3,146 fields (1,429 draft and 1,717 published bodies); 587 candidates still differed after serialization. Those 587 fields and the 1,374 classifier exceptions remain in the classic editor. The audit blocked browser network requests, printed aggregate counts only, and made no production writes.

Element counts describe bodies containing an element, not individual elements: 527 bodies contain images, 474 figures, 439 captions, 137 preformatted blocks, 217 code elements, 152 blockquotes, 720 spans, 49 tables, 21 picture elements, and 12 iframes. Common custom attributes occur in styled spans (620 bodies), paragraph classes (300), paragraph styles (227), paragraph direction (194), and styled list items (191). Unsupported reasons included custom paragraph attributes (564), unsupported spans (545), list item attributes (203), custom captioned images (173), heading attributes (132), and custom divs (91). A body can have several reasons. Custom styles are retained through fallback rather than stripped to increase compatibility.

## Verification commands

```sh
node --test apps/admin/test/normalize-legacy-image-html.test.cjs
CHROMIUM_PATH=/path/to/chromium node apps/admin/test/tiptap-schema-smoke.cjs
```

The browser smoke exercises actual Tiptap imports/serialization, meaningful comparator negatives, and Composer mount/edit/fallback callbacks. CI installs Chromium and runs both commands.

## Before rollout

Review the read-only export audit and unsupported cases, retain the classic fallback for any unsupported markup, and validate the opt-in image built on the native ARM64 GitHub runner. Keep the previous image references available for rollback. The feature branch image tag is isolated from production polling; no database migration is part of this rollout.
