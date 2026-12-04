import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import React from "react";

import { TwoColumnLayout } from "@/components/layouts/twoColumn";
import { options } from "@/pages/api/auth/[...nextauth]";

export const dynamic = "force-dynamic";

export default async function PublicationsLayout({ children }) {
  const session = await getServerSession(options());
  if (!session?.user) {
    redirect(`/login?callbackUrl=${encodeURIComponent("/publications")}`);
  }
  return <TwoColumnLayout>{children}</TwoColumnLayout>;
}
