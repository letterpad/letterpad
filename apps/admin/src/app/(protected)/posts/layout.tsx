import { requirePublicationPage } from "@/lib/publication-page";
import { Metadata } from "next";
import React from "react";

import { TwoColumnLayout } from "@/components/layouts/twoColumn";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Posts",
  description: "This is the posts page",
};
const Layout = async ({ children }) => {
  await requirePublicationPage(false);
  return <TwoColumnLayout>{children}</TwoColumnLayout>;
};

export default Layout;
