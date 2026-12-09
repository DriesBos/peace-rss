import Script from 'next/script';
import { GA_HOST, GA_MEASUREMENT_ID } from '@/lib/analytics';

// Google Analytics, production builds on the live host only.
// Consent Mode defaults to "denied" for everything, so GA sets no cookies
// and sends cookieless pings until a consent banner calls grantAnalytics()
// (lib/analytics.ts). The tag script is only added after the defaults are
// set, so nothing runs with consent granted by accident.
export function Analytics() {
  if (process.env.NODE_ENV !== 'production') return null;

  return (
    <Script id="ga-init" strategy="afterInteractive">
      {`if (location.hostname === '${GA_HOST}') {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  });
  gtag('js', new Date());
  gtag('config', '${GA_MEASUREMENT_ID}');
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}';
  document.head.appendChild(s);
}`}
    </Script>
  );
}
