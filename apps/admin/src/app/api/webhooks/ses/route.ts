import { createVerify } from "node:crypto";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function snsUrl(value: string, region: string) {
  const url = new URL(value);
  if (url.origin !== `https://sns.${region}.amazonaws.com` || url.username || url.password || url.hash) {
    throw new Error("Invalid SNS URL");
  }
  return url;
}

export async function POST(request: Request) {
  const topic = process.env.SES_SNS_TOPIC_ARN;
  if (!topic) return new Response("Not configured", { status: 503 });
  let event: Record<string, string>;
  try {
    const raw = await request.text();
    if (raw.length > 300000) return new Response(null, { status: 413 });
    event = JSON.parse(raw);
    if (event.TopicArn !== topic) throw new Error("Unexpected topic");
    const region = topic.split(":")[3];
    const notification = event.Type === "Notification";
    if (!notification && event.Type !== "SubscriptionConfirmation") throw new Error("Unexpected type");
    const fields = notification
      ? ["Message", "MessageId", ...(event.Subject === undefined ? [] : ["Subject"]), "Timestamp", "TopicArn", "Type"]
      : ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"];
    if (fields.some((key) => typeof event[key] !== "string")) throw new Error("Invalid fields");
    const certUrl = snsUrl(event.SigningCertURL, region);
    if (!/^\/SimpleNotificationService-[a-fA-F0-9]+\.pem$/.test(certUrl.pathname) || certUrl.search) throw new Error("Invalid certificate");
    if (!["1", "2"].includes(event.SignatureVersion)) throw new Error("Invalid signature version");
    const response = await fetch(certUrl, { redirect: "error", signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error("Certificate unavailable");
    const verifier = createVerify(event.SignatureVersion === "2" ? "RSA-SHA256" : "RSA-SHA1");
    verifier.update(fields.map((key) => key + "\n" + event[key] + "\n").join(""));
    if (!verifier.verify(await response.text(), event.Signature, "base64")) throw new Error("Invalid signature");
    if (!notification) {
      const url = snsUrl(event.SubscribeURL, region);
      if (url.pathname !== "/" || url.searchParams.get("Action") !== "ConfirmSubscription" || url.searchParams.get("TopicArn") !== topic || url.searchParams.get("Token") !== event.Token) throw new Error("Invalid confirmation");
      const confirmed = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(5000) });
      return new Response(null, { status: confirmed.ok ? 204 : 503 });
    }
  } catch {
    return new Response("Invalid SNS notification", { status: 400 });
  }
  try {
    const message = JSON.parse(event.Message);
    const type = message.notificationType ?? message.eventType;
    const recipients = type === "Complaint" ? message.complaint?.complainedRecipients :
      type === "Bounce" && message.bounce?.bounceType === "Permanent" ? message.bounce.bouncedRecipients : [];
    for (const recipient of recipients ?? []) {
      if (typeof recipient.emailAddress !== "string") continue;
      const email = recipient.emailAddress.trim().toLowerCase();
      if (!email || email.length > 254) continue;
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
