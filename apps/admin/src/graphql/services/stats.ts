import { PostStatusOptions, PostTypes, StatsResponse } from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { editablePostWhere, publicationResourceWhere } from "@/lib/publications";

export const getStats = async (
  _: unknown,
  { publicationAccess, session, prisma }: ResolverContext
): Promise<StatsResponse> => {
  if (!session?.user.id || !publicationAccess) {
    return { __typename: "StatsError", message: "Choose a publication to see its statistics" };
  }
  const scope = editablePostWhere(publicationAccess, session.user.id);
  const counts = await prisma.post.groupBy({
    by: ["type", "status"], where: scope, _count: { _all: true },
  });
  const result = {
    posts: { published: 0, drafts: 0, trashed: 0 },
    pages: { published: 0, drafts: 0, trashed: 0 }, tags: 0, media: 0,
  };
  for (const row of counts) {
    const group = row.type === PostTypes.Post ? result.posts : result.pages;
    if (row.status === PostStatusOptions.Published) group.published += row._count._all;
    if (row.status === PostStatusOptions.Draft) group.drafts += row._count._all;
    if (row.status === PostStatusOptions.Trashed) group.trashed += row._count._all;
  }
  [result.tags, result.media] = await Promise.all([
    prisma.tag.count({ where: { posts: { some: scope } } }),
    prisma.upload.count({ where: {
      ...publicationResourceWhere(publicationAccess),
      ...(publicationAccess.role === "writer" ? { author_id: session.user.id } : {}),
    } }),
  ]);
  return { __typename: "Stats", ...result };
};
