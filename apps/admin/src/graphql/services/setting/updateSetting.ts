import {
  MutationUpdateOptionsArgs,
  Setting,
  SettingResponse,
} from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { mapSettingToGraphql } from "@/graphql/resolvers/mapper";
import { getRootUrl } from "@/shared/getRootUrl";
import {
  defaultPublicationSiteUrl,
  getPublicationAccess,
  PublicationAccess,
} from "@/lib/publications";

import { ensurePublicationSetting } from "./ensureSetting";

export const updateSetting = async (
  args: MutationUpdateOptionsArgs,
  {
    prisma,
    session,
    publicationAccess,
  }: {
    prisma: ResolverContext["prisma"];
    session?: { user: { id: string } } | null;
    publicationAccess?: PublicationAccess | null;
  }
): Promise<SettingResponse> => {
  if (!session?.user.id) {
    return {
      __typename: "UnAuthorized",
      message: "You are not authenticated",
    };
  }
  const access =
    publicationAccess === undefined
      ? await getPublicationAccess(prisma, session.user.id)
      : publicationAccess;
  if (access?.role !== "owner") {
    return {
      __typename: "UnAuthorized",
      message: "Only the publication owner can edit settings",
    };
  }

  const setting = await ensurePublicationSetting(prisma, access);
  const settings = args.options.at(-1);
  if (!settings)
    return { __typename: "NotFound", message: "Settings input missing" };

  const data = {} as ChangeTypeOfKeys<
    Omit<Setting, "__typename">,
    "menu" | "banner" | "site_logo" | "site_favicon" | "design",
    string
  >;

  Object.keys(settings).map((option) => {
    let value = settings[option];

    if (option === "css") {
      value = value ?? "";
    }
    const isImageOption =
      settings.banner || settings.site_logo || settings.site_favicon;

    const internalImage = isImageOption?.src.startsWith(getRootUrl());
    if (isImageOption && internalImage) {
      isImageOption.src = isImageOption.src?.replace(getRootUrl(), "");

      value = JSON.stringify(isImageOption);
    }
    if (
      ["menu", "banner", "site_logo", "site_favicon", "design"].includes(option)
    ) {
      value = JSON.stringify(value);
    }

    data[option] = value;
  });
  if (settings.site_url) {
    try {
      const res = await fetch(settings.site_url);
      const isLetterpadSite = res.headers.get("x-platform") === "Letterpad";
      if (!isLetterpadSite) {
        return {
          message: "The site url is not a valid Letterpad site",
          __typename: "NotFound",
        };
      }
    } catch (e) {
      return {
        message: "The site url is not a valid Letterpad site",
        __typename: "NotFound",
      };
    }
  }
  const updated = await prisma.setting.update({
    data: { ...data, publication_id: access.id },
    where: { id: setting.id },
  });
  if (settings.site_title?.trim()) await prisma.publication.update({
    where: { id: access.id }, data: { name: settings.site_title.trim() },
  });
  return {
    ...mapSettingToGraphql(updated),
    site_url: updated.site_url || defaultPublicationSiteUrl(access.slug),
    __typename: "Setting",
  };
};

export type ChangeTypeOfKeys<
  T extends object,
  Keys extends keyof T,
  NewType,
> = {
  // Loop to every key. We gonna check if the key
  // is assignable to Keys. If yes, change the type.
  // Else, retain the type.
  [key in keyof T]: key extends Keys ? NewType : T[key];
};
