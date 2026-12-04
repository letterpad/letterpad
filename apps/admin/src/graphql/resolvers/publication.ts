import { ResolverContext } from "@/graphql/context";
import { getPublicationSiteUrl, PublicationIdentity } from "@/lib/publications";

export async function resolvePostPublication(
  post: { id: string },
  _: unknown,
  { prisma, publication }: ResolverContext
) {
  const { publication_id, author_id } = post as {
    id: string;
    publication_id?: string | null;
    author_id?: string;
  };
  let identity: PublicationIdentity | null;
  if (
    publication &&
    (publication_id === publication.id ||
      (!publication_id && publication.id === author_id))
  ) {
    identity = publication;
  } else if (publication_id) {
    identity = await prisma.publication.findUnique({
      where: { id: publication_id },
    });
  } else if (author_id) {
    identity = await prisma.publication.findUnique({
      where: { owner_id: author_id },
    });
  } else {
    return undefined;
  }
  return identity
    ? { ...identity, site_url: await getPublicationSiteUrl(prisma, identity) }
    : undefined;
}

export default {
  Query: {
    publication: async (
      _: unknown,
      _args: unknown,
      { prisma, publication }: ResolverContext
    ) =>
      publication
        ? {
            ...publication,
            site_url: await getPublicationSiteUrl(prisma, publication),
          }
        : undefined,
  },
};
