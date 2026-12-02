import { domainToASCII } from "node:url";

// SES feedback and SMTP envelopes must use the same normalized mailbox key.
export function normalizeEmail(value: string): string {
  const email = value.trim();
  const at = email.lastIndexOf("@");
  const domain = domainToASCII(email.slice(at + 1));
  if (at <= 0 || !domain) throw new Error("Invalid email address");
  const normalized = `${email.slice(0, at)}@${domain}`.toLowerCase();
  if (normalized.length > 254) throw new Error("Email address too long");
  return normalized;
}
