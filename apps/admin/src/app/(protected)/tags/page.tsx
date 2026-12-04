import { WorkspacePageHeader as PageHeader } from "@/components/layouts/workspace-header";

import { Feature } from "./_feature";

const EditableTable = () => {
  return (
    <>
      <PageHeader className="site-page-header" title="Tags">
        <span className="help-text">
          Tags are essentially categories. They allow you to group posts
          together using whatever tag you want and then use these tags to setup
          your navigation menu.
        </span>
      </PageHeader>
      <Feature />
    </>
  );
};

export default EditableTable;
