import { MutationResolvers, QueryResolvers } from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";

import { getDomain, removeDomain } from "../services/domain";
import { check } from "../services/domain/check";
import {
  managedDomainMessage,
  usesManagedDomains,
} from "../services/domain/provider";

import { Optional } from "@/types";

const Query: Optional<QueryResolvers<ResolverContext>> = {
  domain: async (_root, _args, context) => {
    return getDomain(_args, context);
  },
  certs: async (_root, _args) => {
    return false;
  },
};

const Mutation: Optional<MutationResolvers<ResolverContext>> = {
  addDomain: async (_, { domain }, context) => {
    const access = context.publicationAccess;
    if (access?.role !== "owner" || !domain) {
      return {
        ok: false,
        message: "No session found",
      };
    }

    if (usesManagedDomains()) {
      return { __typename: "DomainError", message: managedDomainMessage };
    }

    const response = await fetch(
      `https://api.vercel.com/v9/projects/${process.env.VERCEL_PROJECT_ID}/domains?teamId=${process.env.VERCEL_TEAM_ID}`,
      {
        body: JSON.stringify({ name: domain.trim().toLowerCase() }),
        headers: {
          Authorization: `Bearer ${process.env.VERCEL_AUTH_BEARER_TOKEN}`,
          "Content-Type": "application/json",
        },
        method: "POST",
      }
    );

    const data = await response.json();
    if (data.error?.code == "forbidden") {
      // eslint-disable-next-line no-console
      console.log(data.error);
      return {
        __typename: "DomainError",
        message: "Forbidden",
      };
    } else if (data.error?.code == "domain_taken") {
      return {
        __typename: "DomainError",
        message: "Domain is taken",
      };
    } else if (data.error?.code == "domain_already_in_use") {
      return {
        __typename: "DomainError",
        message: "Domain is already in use",
      };
    }

    const dbResponse = await context.prisma.domain.upsert({
      create: {
        name: domain.trim().toLowerCase(),
        mapped: true,
        ssl: false,
        author_id: access.owner_id,
        publication_id: access.id,
      },
      update: {
        name: domain.trim().toLowerCase(),
        mapped: true,
        publication_id: access.id,
      },
      where: { author_id: access.owner_id },
    });

    await check(domain);
    // await enqueueEmailAndSend({
    //   author_id: context.session.user.id,
    //   template_id: EmailTemplates.DomainMapSuccess,
    // });
    return {
      __typename: "Domain",
      ...dbResponse,
      verification: data.verification,
      configured: !data.misconfigured,
    };
  },
  removeDomain: async (_, _args, context) => {
    return removeDomain(_args, context);
  },
};

export default { Query, Mutation };
