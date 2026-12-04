import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getServerSession } from "@/graphql/context";
import { prisma } from "@/lib/prisma";
import { PUBLICATION_COOKIE, resolvePublicationAccess } from "@/lib/publications";

export async function requirePublicationPage(ownerOnly = false) {
  const session = await getServerSession();
  if (!session?.user?.id) redirect("/login");
  const publication = await resolvePublicationAccess(
    prisma, session.user.id, null, cookies().get(PUBLICATION_COOKIE)?.value
  );
  if (!publication || (ownerOnly && publication.role !== "owner")) redirect("/publications");
  return publication;
}
