import {
  activePublicationCookie,
  publicationSlugFromName,
  registrationDestination,
} from "./utils";

describe("publication UI helpers", () => {
  it("creates a URL-safe slug from a publication name", () => {
    expect(publicationSlugFromName("  North & South: Essays!  ")).toBe("north-south-essays");
    expect(publicationSlugFromName("---")).toBe("");
  });

  it("sets the active publication cookie for the whole site", () => {
    expect(activePublicationCookie("team / #1")).toBe(
      "letterpad_publication=team%20%2F%20%231; Path=/; SameSite=Lax",
    );
  });

  it("keeps each registration choice on its requested post-auth route", () => {
    expect(registrationDestination("publication")).toBe("/publications?create=1");
    expect(registrationDestination("reader")).toBe("/publications?reader=1");
  });
});
