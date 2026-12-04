import { Navigation, NavigationType } from "letterpad-graphql";

import { prisma } from "@/lib/prisma";
import {
  PublicationIdentity,
  publicationResourceWhere,
} from "@/lib/publications";

interface UpdateMenuProps {
  publication: PublicationIdentity;
  isPage: boolean;
  slug: string;
  originalName?: string;
  prevOriginalName: string;
}
export async function updateMenuOnTitleChange(props: UpdateMenuProps) {
  const { isPage, prevOriginalName, originalName, publication, slug } = props;

  if (isPage) {
    const setting = await prisma.setting.findFirst({
      where: publicationResourceWhere(publication),
      select: { id: true, menu: true },
    });
    if (!setting) return false;
    const jsonMenu = JSON.parse(setting.menu || "[]") as Navigation[];

    const updatedMenu = jsonMenu.map((item) => {
      if (
        item.type === NavigationType.Page &&
        item.original_name === prevOriginalName
      ) {
        if (originalName) item.original_name = originalName;
        item.slug = slug;
      }
      return item;
    });

    await prisma.setting.update({
      data: { menu: JSON.stringify(updatedMenu) },
      where: { id: setting.id },
    });
  }
}
