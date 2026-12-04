import { Content } from "@/components/client-wrapper";
import { WorkspacePageHeader as PageHeader } from "@/components/layouts/workspace-header";
import { UpgradeBanner } from "@/components/upgrade-plan-banner/upgrade-banner";

import { Feature } from "@/app/(protected)/domain-mapping/_feature";
import { ManagedDomain } from "@/app/(protected)/domain-mapping/_feature/components/managed-domain";
import {
  managedDomainMessage,
  usesManagedDomains,
} from "@/graphql/services/domain/provider";

interface Props {
  readOnly: boolean;
}

const DomainMapping: React.FC<Props> = () => {
  return (
    <>
      <PageHeader className="site-page-header" title="Domain Mapping">
        <span className="help-text">
          Here you can connect a domain to your Letterpad blog. This will allow
          you to use your own domain instead of the default subdomain provided
          by Letterpad.
        </span>
      </PageHeader>

      <Content>
        <div className="flex max-w-4xl flex-auto flex-col gap-1">
          {usesManagedDomains() ? (
            <ManagedDomain description={managedDomainMessage} />
          ) : (
            <>
              <UpgradeBanner />
              <Feature />
            </>
          )}
        </div>
      </Content>
    </>
  );
};

export default DomainMapping;
