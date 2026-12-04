import { notFound } from 'next/navigation';
import { isInMaintenanceModeEnabled } from 'ui/dist/server.mjs';

import { Navbar } from '../../components/navbar';
import { getAuthorAndSettingsData } from '../../data';

const Layout = async ({ children }) => {
  const isInMaintenanceMode = await isInMaintenanceModeEnabled();
  if (isInMaintenanceMode) {
    return <>{children}</>;
  }
  const data = await getAuthorAndSettingsData();
  if (!data) {
    notFound();
  }
  return (
    <>
      <Navbar
        settings={data.settings}
        publication={data.publication}
        me={data.me}
      />
      {children}
    </>
  );
};
export default Layout;
