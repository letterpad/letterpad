import nodemailer from "nodemailer";
import addressparser from "nodemailer/lib/addressparser";
import SMTPTransport from "nodemailer/lib/smtp-transport";

import { normalizeEmail } from "@/lib/email-address";
import { prisma } from "@/lib/prisma";

const preview = process.env.LETTERPAD_PREVIEW === "true";
const transporter = nodemailer.createTransport(preview ? {
  host: "mailpit",
  port: 1025,
  secure: false,
} : {
  service: "aws",
  auth: {
    user: process.env.SMTP_USERNAME,
    pass: process.env.SMTP_PASSWORD,
  },
  host: process.env.SMTP_HOST,
  port: 465,
});

interface Props {
  from: string;
  to?: string;
  subject: string;
  html: string;
  replyTo?: string;
  bcc?: string;
}

export const mail = async (
  mailOptions: Props,
  addBcc = true
): Promise<SMTPTransport.SentMessageInfo & { skipped?: true }> => {
  const options = { ...mailOptions };
  if (process.env.LETTERPAD_PLATFORM === "true" && addBcc) {
    options.bcc = [options.bcc, process.env.SENDER_EMAIL]
      .filter(Boolean)
      .join(", ");
  }
  if (process.env.SES_SNS_TOPIC_ARN) {
    const to = addressparser(options.to ?? "", { flatten: true });
    const bcc = addressparser(options.bcc ?? "", { flatten: true });
    const addresses = [...to, ...bcc].map(({ address }) =>
      normalizeEmail(address)
    );
    const suppressed = await prisma.emailSuppression.findMany({
      where: { email: { in: addresses } },
      select: { email: true },
    });
    const blocked = new Set(suppressed.map(({ email }) => email));
    const serialize = (recipients: typeof to) =>
      recipients
        .filter(({ address }) => !blocked.has(normalizeEmail(address)))
        .map(({ address, name }) =>
          name ? `"${name.replace(/["\\]/g, "\\$&")}" <${address}>` : address
        )
        .join(", ");
    options.to = serialize(to);
    options.bcc = serialize(bcc);
    if (!options.to && !options.bcc) {
      if (addresses.length === 0) throw new Error("No email recipients");
      // A suppression is terminal, not a transport failure. Queue consumers can
      // acknowledge the item without retrying an address SES must not receive.
      return {
        skipped: true,
        accepted: [],
        rejected: [],
        pending: [],
        envelope: { from: options.from, to: [] },
        messageId: "",
        response: "Skipped: all recipients are suppressed",
      };
    }
  }
  return new Promise((resolve, reject) => {
    transporter.sendMail(options, function (err, info) {
      if (err) reject(err);
      else resolve(info);
    });
  });
};

export const hasCredentials = () => {
  if (preview) return true;
  return (
    process.env.SMTP_USERNAME &&
    process.env.SMTP_PASSWORD &&
    process.env.SMTP_HOST
  );
};
