import { requirePublicationPage } from "@/lib/publication-page";

import React from "react";

import { TwoColumnLayout } from "@/components/layouts/twoColumn";

const Layout = async ({ children }) => {
  await requirePublicationPage(false);
  return <TwoColumnLayout>{children}</TwoColumnLayout>;
};

export default Layout;
