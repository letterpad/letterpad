const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");

const admin = path.resolve(__dirname, "..");
function load(relative, overrides = {}) {
  const filename = path.join(admin, relative);
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;
  const module = { exports: {} };
  const sandbox = {
    module,
    exports: module.exports,
    require: (name) =>
      Object.hasOwn(overrides, name)
        ? overrides[name]
        : name === "@/lib/email-address"
          ? load("src/lib/email-address.ts").exports
          : require(name),
    process: {
      env: { SES_SNS_TOPIC_ARN: "arn:aws:sns:eu-west-1:123456789012:feedback" },
    },
    Request,
    Response,
    URL,
    AbortSignal,
    TextDecoder,
    Buffer,
    console,
  };
  vm.runInNewContext(output, sandbox, { filename });
  return { exports: module.exports, env: sandbox.process.env, sandbox };
}
function mailHarness(suppressed = []) {
  const sent = [];
  const check = ({ where }) =>
    suppressed.filter((email) => where.email.in.includes(email));
  const prisma = {
    emailSuppression: {
      findFirst: async (args) =>
        check(args).map((email) => ({ email }))[0] || null,
      findMany: async (args) => check(args).map((email) => ({ email })),
    },
  };
  const fixture = load("src/lib/mail.ts", {
    "@/lib/prisma": { prisma },
    nodemailer: {
      createTransport: () => ({
        sendMail: (options, callback) => {
          sent.push(options);
          callback(null, {
            accepted: ["good@example.com"],
            rejected: [],
            response: "250 OK",
          });
        },
      }),
    },
  });
  return { ...fixture, sent, prisma };
}

test("mixed recipients: remove only the suppressed mailbox and preserve quoted display names", async () => {
  const {
    exports: { mail },
    sent,
  } = mailHarness(["bad@example.com"]);
  await mail(
    {
      from: "sender@example.com",
      to: '"Bad" <bad@example.com>, "Good, Friend" <good@example.com>',
      subject: "test",
      html: "test",
    },
    false
  );
  assert.equal(sent.length, 1);
  const addresses = require("nodemailer/lib/addressparser")(sent[0].to, {
    flatten: true,
  });
  assert.deepEqual(
    addresses.map((a) => a.address),
    ["good@example.com"]
  );
  assert.equal(addresses[0].name, "Good, Friend");
});

test("all suppressed recipients resolve as terminal skipped mail without SMTP", async () => {
  const {
    exports: { mail },
    sent,
  } = mailHarness(["bad@example.com"]);
  const result = await mail(
    {
      from: "sender@example.com",
      to: "BAD@example.com",
      subject: "test",
      html: "test",
    },
    false
  );
  assert.equal(result.skipped, true);
  assert.equal(result.accepted.length, 0);
  assert.equal(sent.length, 0);
});

test("filter suppressed BCC while preserving allowed To and caller BCC on platform sends", async () => {
  const h = mailHarness(["blocked@example.com", "admin@example.com"]);
  Object.assign(h.env, {
    LETTERPAD_PLATFORM: "true",
    SENDER_EMAIL: "admin@example.com",
  });
  const input = {
    from: "sender@example.com",
    to: "good@example.com",
    bcc: "blocked@example.com, copy@example.com",
    subject: "test",
    html: "test",
  };
  await h.exports.mail(input);
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].to, "good@example.com");
  assert.equal(h.sent[0].bcc, "copy@example.com");
  assert.equal(input.bcc, "blocked@example.com, copy@example.com");
});

test("suppression database outage fails closed instead of sending", async () => {
  const h = mailHarness();
  h.prisma.emailSuppression.findMany = async () => {
    throw new Error("database unavailable");
  };
  await assert.rejects(
    h.exports.mail(
      {
        from: "sender@example.com",
        to: "good@example.com",
        subject: "test",
        html: "test",
      },
      false
    ),
    /database unavailable/
  );
  assert.equal(h.sent.length, 0);
});

test("feature disabled does not query the suppression model", async () => {
  const h = mailHarness();
  delete h.env.SES_SNS_TOPIC_ARN;
  h.prisma.emailSuppression.findMany = async () => {
    throw new Error("must not query");
  };
  await h.exports.mail(
    {
      from: "sender@example.com",
      to: "good@example.com",
      subject: "test",
      html: "test",
    },
    false
  );
  assert.equal(h.sent.length, 1);
});

test("Unicode and ASCII domain spellings share one suppression entry", async () => {
  const h = mailHarness(["user@xn--bcher-kva.example"]);
  const result = await h.exports.mail(
    {
      from: "sender@example.com",
      to: "user@bücher.example",
      subject: "test",
      html: "test",
    },
    false
  );
  assert.equal(result.skipped, true);
  assert.equal(h.sent.length, 0);
});
test("feedback canonicalizes Unicode domains before persistence", async () => {
  const h = webhook();
  assert.equal(
    (
      await h.post(
        signed({
          notificationType: "Bounce",
          bounce: {
            bounceType: "Permanent",
            bouncedRecipients: [{ emailAddress: "USER@bücher.example" }],
          },
        })
      )
    ).status,
    204
  );
  assert.ok(h.records.has("user@xn--bcher-kva.example"));
});
test("MySQL stores the full supported email address length", () => {
  const migration = fs.readFileSync(
    path.join(
      admin,
      "prisma/mysql/migrations/20261202000000_email_suppression/migration.sql"
    ),
    "utf8"
  );
  assert.match(migration, /`email` VARCHAR\(254\)/);
  assert.match(
    fs.readFileSync(
      path.join(admin, "prisma/mysql/schema_mysql.prisma"),
      "utf8"
    ),
    /email\s+String\s+@id\s+@db\.VarChar\(254\)/
  );
});

test("actual Nodemailer MIME hides BCC while preserving its delivery envelope", async () => {
  const realMailer = require("nodemailer");
  const h = load("src/lib/mail.ts", {
    "@/lib/prisma": {
      prisma: {
        emailSuppression: {
          findMany: async () => [{ email: "bad@example.com" }],
        },
      },
    },
    nodemailer: {
      createTransport: () =>
        realMailer.createTransport({
          name: "SMTP MIME test sink",
          version: "1",
          // StreamTransport deliberately retains BCC; SMTP's MIME does not.
          send(message, done) {
            const envelope = message.message.getEnvelope();
            message.message.keepBcc = false;
            message.message.build((error, buffer) =>
              done(error, { envelope, message: buffer })
            );
          },
        }),
    },
  });
  const result = await h.exports.mail(
    {
      from: "sender@example.com",
      to: "bad@example.com, good@example.com",
      bcc: "hidden@example.com",
      subject: "test",
      html: "test",
    },
    false
  );
  assert.deepEqual(Array.from(result.envelope.to), [
    "good@example.com",
    "hidden@example.com",
  ]);
  const mime = result.message.toString();
  assert.doesNotMatch(mime, /^Bcc:/im);
  assert.doesNotMatch(mime, /hidden@example\.com|bad@example\.com/);
  assert.match(mime, /To: good@example\.com/);
});

const crypto = require("node:crypto");
const keys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const certificate = keys.publicKey.export({ type: "spki", format: "pem" });
function signed(message, extra = {}) {
  const event = {
    Type: "Notification",
    MessageId: "unit-notification",
    TopicArn: "arn:aws:sns:eu-west-1:123456789012:feedback",
    Timestamp: "2026-12-02T12:00:00Z",
    Message: JSON.stringify(message),
    SigningCertURL:
      "https://sns.eu-west-1.amazonaws.com/SimpleNotificationService-abcdef.pem",
    SignatureVersion: "2",
    ...extra,
  };
  const fields =
    event.Type === "Notification"
      ? [
          "Message",
          "MessageId",
          ...(event.Subject === undefined ? [] : ["Subject"]),
          "Timestamp",
          "TopicArn",
          "Type",
        ]
      : [
          "Message",
          "MessageId",
          "SubscribeURL",
          "Timestamp",
          "Token",
          "TopicArn",
          "Type",
        ];
  event.Signature = crypto
    .sign(
      event.SignatureVersion === "2" ? "RSA-SHA256" : "RSA-SHA1",
      Buffer.from(fields.map((k) => k + "\n" + event[k] + "\n").join("")),
      keys.privateKey
    )
    .toString("base64");
  return event;
}
function webhook() {
  const records = new Map();
  const fetched = [];
  const h = load("src/app/api/webhooks/ses/route.ts", {
    "@/lib/prisma": {
      prisma: {
        emailSuppression: {
          upsert: async (args) => {
            records.set(args.where.email, args.create);
            return args.create;
          },
        },
      },
    },
  });
  h.sandbox.fetch = async (url) => {
    fetched.push(String(url));
    return new Response(certificate);
  };
  return {
    ...h,
    records,
    fetched,
    post: (event) =>
      h.exports.POST(
        new Request("https://unit.invalid/api/webhooks/ses", {
          method: "POST",
          body: JSON.stringify(event),
        })
      ),
  };
}
const bounce = {
  notificationType: "Bounce",
  bounce: {
    bounceType: "Permanent",
    bouncedRecipients: [{ emailAddress: " BAD@example.com " }],
  },
};

test("valid signed permanent bounce is normalized, stored and idempotent", async () => {
  const h = webhook();
  const event = signed(bounce);
  assert.equal((await h.post(event)).status, 204);
  assert.equal((await h.post(event)).status, 204);
  assert.equal(h.records.size, 1);
  assert.equal(h.records.get("bad@example.com").reason, "Bounce");
});
test("complaints are suppressed; temporary bounces are not", async () => {
  const h = webhook();
  assert.equal(
    (
      await h.post(
        signed({
          notificationType: "Bounce",
          bounce: {
            bounceType: "Transient",
            bouncedRecipients: [{ emailAddress: "temp@example.com" }],
          },
        })
      )
    ).status,
    204
  );
  assert.equal(h.records.size, 0);
  assert.equal(
    (
      await h.post(
        signed({
          eventType: "Complaint",
          complaint: {
            complainedRecipients: [{ emailAddress: "spam@example.com" }],
          },
        })
      )
    ).status,
    204
  );
  assert.equal(h.records.get("spam@example.com").reason, "Complaint");
});
test("tampered notifications and foreign signing-certificate hosts are rejected", async () => {
  const h = webhook();
  const event = signed(bounce);
  event.Message += " ";
  assert.equal((await h.post(event)).status, 400);
  assert.equal(
    (
      await h.post(
        signed(bounce, { SigningCertURL: "https://evil.invalid/cert.pem" })
      )
    ).status,
    400
  );
  assert.equal(h.fetched.length, 1);
  assert.equal(h.records.size, 0);
});
test("certificate service outage is retryable instead of permanently rejecting valid notifications", async () => {
  const h = webhook();
  h.sandbox.fetch = async () => new Response("unavailable", { status: 503 });
  assert.equal((await h.post(signed(bounce))).status, 503);
  assert.equal(h.records.size, 0);
});
test("suppression persistence failure is retryable", async () => {
  const h = webhook();
  const failed = load("src/app/api/webhooks/ses/route.ts", {
    "@/lib/prisma": {
      prisma: {
        emailSuppression: {
          upsert: async () => {
            throw new Error("database unavailable");
          },
        },
      },
    },
  });
  failed.sandbox.fetch = h.sandbox.fetch;
  assert.equal(
    (
      await failed.exports.POST(
        new Request("https://unit.invalid", {
          method: "POST",
          body: JSON.stringify(signed(bounce)),
        })
      )
    ).status,
    503
  );
});
test("reject malformed signed recipient payloads without retrying them forever", async () => {
  const h = webhook();
  assert.equal(
    (
      await h.post(
        signed({
          notificationType: "Complaint",
          complaint: {
            complainedRecipients: { emailAddress: "bad@example.com" },
          },
        })
      )
    ).status,
    400
  );
});
test("SNS body limit is measured in bytes", async () => {
  const h = webhook();
  assert.equal(
    (
      await h.exports.POST(
        new Request("https://unit.invalid", {
          method: "POST",
          body: "é".repeat(160000),
        })
      )
    ).status,
    413
  );
});
test("signed subscription confirmation only follows the configured SNS topic", async () => {
  const h = webhook();
  const topic = h.env.SES_SNS_TOPIC_ARN;
  const extra = {
    Type: "SubscriptionConfirmation",
    Token: "unit-token",
    SubscribeURL:
      "https://sns.eu-west-1.amazonaws.com/?" +
      new URLSearchParams({
        Action: "ConfirmSubscription",
        TopicArn: topic,
        Token: "unit-token",
      }),
  };
  assert.equal((await h.post(signed({}, extra))).status, 204);
  assert.equal(h.fetched.length, 2);
});

test("subscriber cron acknowledges suppressed mail and does not send/retry it on the next tick", async () => {
  const sender = mailHarness(["bad@example.com"]);
  let active = true;
  let queued = [
    {
      post_id: "post-1",
      author_id: "author-1",
      to: "bad@example.com",
      title: "test",
      excerpt: "test",
      link: "https://unit.invalid/post",
      author_name: "Writer",
      site_title: "Test",
      cover_image: "",
      __typename: "Followers",
    },
  ];
  let cleared = 0;
  const h = load("src/app/(protected)/api/cron/1h/mail-subscribers/route.ts", {
    "letterpad-graphql": {
      MailStatus: { Active: "ACTIVE", Sent: "SENT" },
      PostStatusOptions: { Published: "PUBLISHED" },
    },
    "next/server": { NextResponse: { json: Response.json } },
    "@/lib/mail": sender.exports,
    "@/lib/prisma": {
      prisma: {
        post: {
          findMany: async () =>
            active
              ? [
                  {
                    id: "post-1",
                    author_id: "author-1",
                    publication_id: null,
                    author: { id: "author-1", name: "Writer" },
                  },
                ]
              : [],
          updateMany: async () => {
            active = false;
            return { count: 1 };
          },
        },
      },
    },
    "@/lib/publications": {
      getPublicationAccess: async () => ({
        id: "publication-1",
        owner_id: "author-1",
        role: "owner",
      }),
    },
    "@/lib/redis": {
      getQueuedSubscriberEmails: async () => queued,
      getKeyForEmailSubscription: (id) => id,
      delQueuedSubscriberEmails: async () => {
        queued = [];
        cleared++;
      },
    },
    "@/graphql/mail/template": {
      getTemplate: async () => ({ subject: "test", body: "test" }),
    },
    "@/graphql/mail/templates/base": {
      baseTemplate: "{{ content }}{{ unsubscribe_link }}{{ signature }}",
    },
    "@/graphql/mail/utils": { addLineBreaks: (s) => s },
    "@/graphql/types": { EmailTemplates: { NewPost: "new-post" } },
    "@/shared/getRootUrl": { getRootUrl: () => "https://unit.invalid" },
    "@/shared/token": { getUnsubscribeToken: async () => "unit-token" },
  });
  h.env.CRON_SECRET = "unit-cron";
  const request = () =>
    new Request("https://unit.invalid", {
      headers: { authorization: "Bearer unit-cron" },
    });
  assert.equal((await h.exports.GET(request())).status, 200);
  assert.equal((await h.exports.GET(request())).status, 200);
  assert.equal(sender.sent.length, 0);
  assert.equal(queued.length, 0);
  assert.equal(cleared, 1);
  assert.equal(active, false);
});

test("every supported database provider has an additive suppression migration", () => {
  for (const provider of ["sqlite", "mysql", "postgres"]) {
    const migration = path.join(
      admin,
      "prisma",
      provider,
      "migrations",
      "20261202000000_email_suppression",
      "migration.sql"
    );
    assert.ok(
      fs.existsSync(migration),
      provider + " suppression migration missing"
    );
    assert.match(fs.readFileSync(migration, "utf8"), /CREATE TABLE/);
    assert.doesNotMatch(fs.readFileSync(migration, "utf8"), /DROP TABLE/);
  }
});
