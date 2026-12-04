import { SettingResponse } from "letterpad-graphql";
import { cache } from "react";

import { ResolverContext } from "@/graphql/context";
import { mapSettingToGraphql } from "@/graphql/resolvers/mapper";

import { ensurePublicationSetting } from "./ensureSetting";

export const getSetting = cache(
  async (
    _args: unknown,
    { prisma, publication }: ResolverContext
  ): Promise<SettingResponse> => {
    if (!publication) {
      return { __typename: "UnAuthorized", message: "No publication selected" };
    }
    const setting = await ensurePublicationSetting(prisma, publication);
    return mapSettingToGraphql(setting);
  }
);
