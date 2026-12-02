# SES bounce and complaint feedback

This feature is opt-in. Do not configure `SES_SNS_TOPIC_ARN` until the database migration and application deployment have both completed.

## Safe rollout

1. Back up the database, then apply the committed additive `EmailSuppression` migration using the existing Prisma deployment process for the configured provider (PostgreSQL, MySQL or SQLite). Do not use a reset or destructive schema push.
2. Deploy the application. Without `SES_SNS_TOPIC_ARN`, existing sending behavior remains active and the webhook returns 503.
3. Create or reuse a **standard** SNS topic in the SES identity's region. Restrict its publishing policy to the intended SES account and identity. Prefer SNS signature version 2.
4. Set `SES_SNS_TOPIC_ARN` to that exact topic ARN and restart only the affected application service through the normal deployment process.
5. Subscribe the public admin application's HTTPS `/api/webhooks/ses` endpoint, with **raw message delivery disabled**. The application validates the SNS signature and confirms only subscriptions for its configured topic.
6. Configure the SES identity's bounce and complaint notifications to use that topic. Keep existing email feedback forwarding enabled until the full path is verified.
7. With explicit authorization to send test mail, use the SES mailbox simulator bounce and complaint addresses. Verify the signed notification, normalized database entry and a subsequent terminal suppression skip. Never use real customers as test recipients.

## Sending and retry semantics

- Permanent bounces and spam complaints suppress the normalized address. Temporary bounces do not.
- Suppressed `To`/`Bcc` mailboxes are removed individually. Allowed recipients still receive the message; caller BCC recipients are preserved alongside the optional platform copy.
- If every recipient is suppressed, `mail()` resolves with `skipped: true`, no accepted recipients and no SMTP call. It does **not** throw a transport failure or fabricate a delivery/message ID. Existing queue consumers acknowledge the item so it is not retried on each tick. Their legacy `mail_sent`/post mail status means processed, not proof of actual delivery.
- A suppression-database failure rejects the send before SMTP. SMTP errors still reject. This PR does not redesign the existing queue's general transport-failure retry policy.
- Invalid signatures or malformed feedback return 400; certificate/confirmation network failures and database outages return 503 so SNS can retry. Request bodies are bounded by byte size.
- Repeated valid feedback is idempotent through the suppression email primary key. Existing SES account-level suppression entries are **not** imported automatically.

## Verification

Run `node --test apps/admin/test/ses-feedback.test.cjs` from the repository root after installing the existing workspace dependencies. CI executes it before lint, and the PostgreSQL CI deployment applies the new migration. Tests use synthetic recipients, local RSA signing keys and isolated network/database/SMTP adapters; they do not send email or alter AWS.

No new runtime npm dependency or container is required. A suppression-management dashboard is outside this PR. Do not disable SES's own suppression protections or email feedback forwarding merely because this code is merged.
