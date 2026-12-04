import { RemoveDomainResponse } from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { publicationResourceWhere } from "@/lib/publications";

import { check } from "./check";
import { managedDomainMessage, usesManagedDomains } from "./provider";

export const removeDomain = async (
  _args: unknown,
  { prisma, publicationAccess }: ResolverContext
): Promise<RemoveDomainResponse> => {
  if (publicationAccess?.role !== "owner") {
    return {
      ok: false,
      message: "No session found",
    };
  }

  if (usesManagedDomains()) {
    return { ok: false, message: managedDomainMessage };
  }

  const domain = await prisma.domain.findFirst({
    where: publicationResourceWhere(publicationAccess),
  });

  if (!domain) {
    return {
      ok: false,
      message: "No domain found",
    };
  }
  try {
    const response = await fetch(
      `https://api.vercel.com/v9/projects/${process.env.VERCEL_PROJECT_ID}/domains/${domain.name}?teamId=${process.env.VERCEL_TEAM_ID}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.VERCEL_AUTH_BEARER_TOKEN}`,
        },
        method: "DELETE",
      }
    );

    const json = await response.json();
    await check(domain.name);
    // eslint-disable-next-line no-console
    console.log(json);
    await prisma.domain.delete({ where: { id: domain.id } });

    return { ok: true, message: "Domain removed" };
  } catch (err: any) {
    return {
      ok: false,
      message: err.message,
    };
  }
};
