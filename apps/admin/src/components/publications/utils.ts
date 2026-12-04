export type RegistrationChoice = "publication" | "reader";

export const publicationSlugFromName = (name: string) =>
  name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const activePublicationCookie = (id: string) =>
  `letterpad_publication=${encodeURIComponent(id)}; Path=/; SameSite=Lax`;

export const registrationDestination = (choice: RegistrationChoice) =>
  choice === "publication" ? "/publications?create=1" : "/publications?reader=1";
