import { DomainResponse } from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { publicationResourceWhere } from "@/lib/publications";

import { check } from "./check";
import { usesManagedDomains } from "./provider";

export const getDomain = async (
  _args: unknown,
  { prisma, publicationAccess }: ResolverContext
): Promise<DomainResponse> => {
  if (publicationAccess?.role !== "owner") {
    return {
      __typename: "DomainNotFound",
      message: "No Session found",
    };
  }
  try {
    const domain = await prisma.domain.findFirst({
      where: publicationResourceWhere(publicationAccess),
    });
    if (domain) {
      if (usesManagedDomains()) {
        return { __typename: "Domain", ...domain };
      }
      const res = await check(domain.name);
      return {
        __typename: "Domain",
        ...domain,
        ...res,
      };
    }
  } catch (e: any) {
    return {
      __typename: "DomainNotFound",
      message: e.message,
    };
  }
  return {
    __typename: "DomainNotFound",
    message: "Domain not linked",
  };
};
