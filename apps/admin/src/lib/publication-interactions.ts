import type { Prisma } from "@prisma/client";
import type { ResolverContext } from "@/graphql/context";
import { editablePostWhere, publicationResourceWhere } from "./publications";

// Discovery can show published posts from every publication. A site or an
// authenticated workspace narrows that view to its selected publication.
export function interactionPostWhere(context: Pick<ResolverContext, "publication" | "publicationAccess" | "session">): Prisma.PostWhereInput {
  const { publication, publicationAccess, session } = context;
  const published = { status: "published", banned: false };
  if (publicationAccess && session?.user.id) {
    return { AND: [publicationResourceWhere(publicationAccess), {
      OR: [published, editablePostWhere(publicationAccess, session.user.id)],
    }] };
  }
  return { ...published, ...(publication ? publicationResourceWhere(publication) : {}) };
}
