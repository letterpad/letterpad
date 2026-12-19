import React from "react";

import { WorkspacePageHeader as PageHeader } from "@/components/layouts/workspace-header";

import {
  managedDomainMessage,
  usesManagedDomains,
} from "@/graphql/services/domain/provider";

import { Settings } from "./_feature/feature";

const Page = async () => {
  const cloudinaryEnabledByAdmin = !!(
    process.env.CLOUDINARY_KEY &&
    process.env.CLOUDINARY_NAME &&
    process.env.CLOUDINARY_SECRET
  );

  return (
    <>
      <PageHeader className="site-page-header" title="Settings">
        <span className="help-text">Manage your website and account.</span>
      </PageHeader>
      <Settings
        cloudinaryEnabledByAdmin={cloudinaryEnabledByAdmin}
        mcpEnabled={process.env.LETTERPAD_MCP_ENABLED === "true"}
        managedDomains={usesManagedDomains()}
        managedDomainMessage={managedDomainMessage}
      />
    </>
  );
};

export default Page;
