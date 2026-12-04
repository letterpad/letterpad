"use client";
import { useEffect, useState } from "react";

import { Content } from "@/components/client-wrapper";
import { WorkspacePageHeader as PageHeader } from "@/components/layouts/workspace-header";

import { Feature } from "./_feature/feature";

function Profile() {
  const [mount, setMount] = useState(false);

  useEffect(() => {
    setMount(true);
  }, []);

  return (
    <>
      <PageHeader className="site-page-header" title="Profile">
        <span className="help-text">
          Set up your profile. This will be used by themes to add author
          information for your blog posts.
        </span>
      </PageHeader>
      <Content>{mount && <Feature />}</Content>
    </>
  );
}

export default Profile;
