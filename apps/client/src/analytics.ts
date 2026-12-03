export const clientMeasurementId = 'G-7WT72D7TKW';

export const analyticsBootstrap = `
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', '${clientMeasurementId}');
`;

export function sendAnalyticsEvent(
  name: string,
  parameters: Record<string, string | number> = {}
) {
  if (process.env.NODE_ENV !== 'production' || typeof window === 'undefined')
    return;
  const target = window as Window & {
    dataLayer?: unknown[];
    gtag?: (command: string, name: string, parameters: object) => void;
  };
  target.gtag ??= function () {
    (target.dataLayer ??= []).push(arguments);
  };
  target.gtag('event', name, { ...parameters, send_to: clientMeasurementId });
}
