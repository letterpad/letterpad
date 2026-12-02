import { createVerify } from "node:crypto";

import { normalizeEmail } from "@/lib/email-address";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

class SnsUnavailable extends Error {}

function snsUrl(value: string, region: string) {
  const url = new URL(value);
  if (
    url.origin !== `https://sns.${region}.amazonaws.com` ||
    url.username ||
    url.password ||
    url.hash
  ) {
    throw new Error("Invalid SNS URL");
  }
  return url;
}

async function snsFetch(url: URL) {
  try {
    return await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new SnsUnavailable();
  }
}

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytes += value.byteLength;
    if (bytes > 300000) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function POST(request: Request) {
  const topic = process.env.SES_SNS_TOPIC_ARN;
  if (!topic) return new Response("Not configured", { status: 503 });
  let event: Record<string, string>;
  try {
    const raw = await readBody(request);
    if (raw === null) return new Response(null, { status: 413 });
    event = JSON.parse(raw);
    if (event.TopicArn !== topic) throw new Error("Unexpected topic");
    const region = topic.split(":")[3];
    const notification = event.Type === "Notification";
    if (!notification && event.Type !== "SubscriptionConfirmation") {
      throw new Error("Unexpected type");
    }
    const fields = notification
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
    if (fields.some((key) => typeof event[key] !== "string")) {
      throw new Error("Invalid fields");
    }
    const certUrl = snsUrl(event.SigningCertURL, region);
    if (
      !/^\/SimpleNotificationService-[a-fA-F0-9]+\.pem$/.test(
        certUrl.pathname
      ) ||
      certUrl.search
    ) {
      throw new Error("Invalid certificate");
    }
    if (!["1", "2"].includes(event.SignatureVersion)) {
      throw new Error("Invalid signature version");
    }
    const response = await snsFetch(certUrl);
    if (response.status >= 500 || response.status === 429)
      throw new SnsUnavailable();
    if (!response.ok) throw new Error("Certificate unavailable");
    let certificate: string;
    try {
      certificate = await response.text();
    } catch {
      throw new SnsUnavailable();
    }
    const verifier = createVerify(
      event.SignatureVersion === "2" ? "RSA-SHA256" : "RSA-SHA1"
    );
    verifier.update(
      fields.map((key) => key + "\n" + event[key] + "\n").join("")
    );
    if (!verifier.verify(certificate, event.Signature, "base64")) {
      throw new Error("Invalid signature");
    }
    if (!notification) {
      const url = snsUrl(event.SubscribeURL, region);
      if (
        url.pathname !== "/" ||
        url.searchParams.get("Action") !== "ConfirmSubscription" ||
        url.searchParams.get("TopicArn") !== topic ||
        url.searchParams.get("Token") !== event.Token
      ) {
        throw new Error("Invalid confirmation");
      }
      const confirmed = await snsFetch(url);
      return new Response(null, { status: confirmed.ok ? 204 : 503 });
    }
  } catch (error) {
    return error instanceof SnsUnavailable
      ? new Response("SNS temporarily unavailable", { status: 503 })
      : new Response("Invalid SNS notification", { status: 400 });
  }

  let type: string;
  let recipients: { emailAddress: string }[];
  let emails: string[];
  try {
    const message = JSON.parse(event.Message);
    type = message.notificationType ?? message.eventType;
    recipients =
      type === "Complaint"
        ? message.complaint?.complainedRecipients
        : type === "Bounce" && message.bounce?.bounceType === "Permanent"
        ? message.bounce.bouncedRecipients
        : [];
    if (!Array.isArray(recipients)) throw new Error("Invalid recipients");
    emails = recipients.map((recipient) =>
      normalizeEmail(recipient.emailAddress)
    );
  } catch {
    return new Response("Invalid SES feedback", { status: 400 });
  }
  try {
    for (const email of emails) {
      await prisma.emailSuppression.upsert({
        where: { email },
        create: { email, reason: type },
        update: {},
      });
    }
    return new Response(null, { status: 204 });
  } catch {
    return new Response("Unable to process notification", { status: 503 });
  }
}
