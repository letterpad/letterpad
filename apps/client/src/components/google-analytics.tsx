import Script from 'next/script';

import { analyticsBootstrap, clientMeasurementId } from '@/analytics';

export function GoogleAnalytics() {
  if (process.env.NODE_ENV !== 'production') return null;
  return (
    <>
      <Script id="google-analytics" strategy="afterInteractive">
        {analyticsBootstrap}
      </Script>
      <Script
        id="letterpad-client-google-tag"
        strategy="afterInteractive"
        src={`https://www.googletagmanager.com/gtag/js?id=${clientMeasurementId}`}
      />
    </>
  );
}
