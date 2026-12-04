import { PrismaClient } from "@prisma/client";

import {
  defaultPublicationSiteUrl,
  PublicationIdentity,
  publicationResourceWhere,
} from "@/lib/publications";

import { defaultSettings } from "../../db/seed/constants";

export async function ensurePublicationSetting(
  prisma: PrismaClient,
  publication: PublicationIdentity
) {
  const setting = await prisma.setting.findFirst({
    where: publicationResourceWhere(publication),
  });
  if (setting) return setting;

  return prisma.setting.upsert({
    where: { author_id: publication.owner_id },
    create: {
      ...defaultSettings,
      author_id: publication.owner_id,
      publication_id: publication.id,
      site_title: publication.name,
      site_url: defaultPublicationSiteUrl(publication.slug),
    },
    update: { publication_id: publication.id },
  });
}
