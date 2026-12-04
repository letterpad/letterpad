import { Content } from "@/components/client-wrapper";
import { WorkspacePageHeader as PageHeader } from "@/components/layouts/workspace-header";

import { Feature } from "./_feature";

function Subscribers() {
  return (
    <>
      <PageHeader className="site-page-header" title="Subscribers">
        <span className="help-text">
          Here you will find all the users subscribed to your blog.
        </span>
      </PageHeader>
      <Content>
        <Feature />
      </Content>
    </>
  );
}

export default Subscribers;
