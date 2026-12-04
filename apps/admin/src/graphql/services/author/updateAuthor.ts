import { Prisma } from "@prisma/client";
import {
  AuthorResponse,
  InputAuthor,
  MutationUpdateAuthorArgs,
  RegisterStep,
  Role,
} from "letterpad-graphql";

import { ResolverContext } from "@/graphql/context";
import { enqueueEmailAndSend } from "@/graphql/mail/enqueueEmailAndSend";
import { mapAuthorToGraphql } from "@/graphql/resolvers/mapper";
import { EmailTemplates } from "@/graphql/types";
import { sanitizeUsername } from "@/shared/utils";
import { generateAvailableUsername } from "./generateUsername";

interface InputAuthorForDb extends Omit<InputAuthor, "social"> {
  social: string;
}

export const updateAuthor = async (
  args: MutationUpdateAuthorArgs,
  { prisma, session }: ResolverContext
): Promise<AuthorResponse> => {
  if (!session?.user.id) {
    return {
      __typename: "UnAuthorized",
      message: "You are not authorized to update this author",
    };
  }
  const isFavourite =
    session.user.role === Role.Admin &&
    typeof args.author.favourite !== "undefined";

  const existingAuthor = await prisma.author.findFirst({
    where: {
      id: session.user.id,
    },
  });

  if (!existingAuthor)
    return { __typename: "NotFound", message: "Author not found" };

  if (isFavourite) {
    await prisma.author.update({
      where: {
        id: args.author.id,
      },
      data: {
        favourite: args.author.favourite!,
      },
    });
    return {
      __typename: "Author",
      ...mapAuthorToGraphql({
        ...existingAuthor,
        favourite: args.author.favourite!,
      }),
    };
  }
  try {
    const dataToUpdate = {
      ...args.author,
      username: args.author.username?.toLowerCase(),
    } as InputAuthorForDb & {
      verified?: boolean;
      emailVerified?: Date | null;
    };
    if (
      !dataToUpdate.username &&
      dataToUpdate.name &&
      existingAuthor.register_step === RegisterStep.ProfileInfo
    ) {
      dataToUpdate.username = await generateAvailableUsername(
        dataToUpdate.name,
        existingAuthor.email
      );
    }
    const newEmail =
      args.author.email && session.user.email !== args.author.email;

    if (args.author.social) {
      dataToUpdate.social = JSON.stringify(args.author.social);
    }
    if (args.author.username) {
      if (!sanitizeUsername(args.author.username)) {
        return {
          __typename: "Failed",
          message: "Username is not valid",
        };
      }
      const usernameExist = await prisma.author.findFirst({
        where: {
          username: args.author.username,
          id: {
            not: {
              equals: session.user.id,
            },
          },
        },
      });

      if (usernameExist) {
        return {
          __typename: "Failed",
          message: "Username already exist",
        };
      }
    }

    if (newEmail && args.author.email) {
      const emailExist = await prisma.author.findFirst({
        where: {
          email: args.author.email,
          id: {
            not: {
              equals: session.user.id,
            },
          },
        },
      });

      if (emailExist) {
        return {
          __typename: "Failed",
          message: "Email already exist",
        };
      }
      dataToUpdate.verified = false;
      dataToUpdate.emailVerified = null;
    }
    const { id: _id, ...data } = dataToUpdate as Prisma.AuthorUpdateInput;
    const author = await prisma.author.update({
      data: { ...data },
      where: { id: session.user.id },
    });

    if (newEmail) {
      await enqueueEmailAndSend({
        template_id: EmailTemplates.VerifyChangedEmail,
        author_id: author.id,
      });
    }
    return {
      __typename: "Author",
      ...mapAuthorToGraphql(author),
    };
  } catch (e: any) {
    return {
      __typename: "Exception",
      message: "Something wrong happened",
    };
  }
};
