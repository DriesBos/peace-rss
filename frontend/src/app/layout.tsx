import type { Metadata, Viewport } from 'next';
import { landingCopy } from '@/content/landing';
import localFont from 'next/font/local';
import { Instrument_Serif } from 'next/font/google';
import '@/styles/app.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { Analytics } from '@/components/Analytics/Analytics';
import { ServiceWorker } from '@/components/ServiceWorker/ServiceWorker';
import { WebVitals } from '@/components/WebVitals/WebVitals';
import { FontFamilyController } from '@/components/FontFamilyController/FontFamilyController';
import Notifications from '@/components/Notifications/Notifications';
import { QueryProvider } from '@/components/QueryProvider/QueryProvider';
import { TypeSizeController } from '@/components/TypeSizeController/TypeSizeController';
import { DEFAULT_FONT_FAMILY } from '@/lib/fontFamily';
import { DEFAULT_THEME, THEME_OPTIONS } from '@/lib/theme';
import { DEFAULT_TYPE_SIZE } from '@/lib/typeSize';

const untitledSans = localFont({
  src: [
    {
      path: '../fonts/untitled/untitled-sans-regular.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../fonts/untitled/untitled-sans-regular-italic.woff2',
      weight: '400',
      style: 'italic',
    },
    {
      path: '../fonts/untitled/untitled-sans-bold.woff2',
      weight: '700',
      style: 'normal',
    },
    {
      path: '../fonts/untitled/untitled-sans-bold-italic.woff2',
      weight: '700',
      style: 'italic',
    },
  ],
  variable: '--font-untitled-sans',
});

const soulSister = localFont({
  src: [
    {
      path: '../fonts/soulsister/soulsister.woff2',
      weight: '400',
      style: 'normal',
    },
  ],
  variable: '--font-soul-sister',
});

const cheltenham = localFont({
  src: [
    {
      path: '../fonts/celtenham/cheltenham-normal-700.woff2',
      weight: '700',
      style: 'normal',
    },
  ],
  // Serif is opt-in (Settings > Typography): load it when used, don't preload.
  preload: false,
  variable: '--font-cheltenham',
});

const imperial = localFont({
  src: [
    {
      path: '../fonts/imperial-normal-400.woff2',
      weight: '400',
      style: 'normal',
    },
  ],
  // Serif is opt-in (Settings > Typography): load it when used, don't preload.
  preload: false,
  variable: '--font-imperial',
});

// Headlines on the signed-out landing page.
const instrumentSerif = Instrument_Serif({
  weight: '400',
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-instrument-serif',
});

export const metadata: Metadata = {
  // Absolute links for share images and canonical URLs.
  metadataBase: new URL(process.env.BETTER_AUTH_URL || 'https://komorebi-reader.com'),
  title: landingCopy.meta.title,
  description: landingCopy.meta.description,
  manifest: '/manifest.json',
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/komorebi-favicon-black.svg', type: 'image/svg+xml', sizes: 'any' },
      {
        url: '/komorebi-favicon-black.svg',
        type: 'image/svg+xml',
        sizes: 'any',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/komorebi-favicon-white.svg',
        type: 'image/svg+xml',
        sizes: 'any',
        media: '(prefers-color-scheme: dark)',
      },
    ],
    apple: [
      { url: '/images/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#e3e3d1' },
    { media: '(prefers-color-scheme: dark)', color: '#3d3f31' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${untitledSans.variable} ${soulSister.variable} ${cheltenham.variable} ${imperial.variable} ${instrumentSerif.variable}`}
        data-font-family={DEFAULT_FONT_FAMILY}
        data-type-size={DEFAULT_TYPE_SIZE}
      >
        <ThemeProvider
          attribute="data-theme"
          defaultTheme={DEFAULT_THEME}
          themes={THEME_OPTIONS.filter((theme) => theme !== 'system')}
          enableSystem={true}
          storageKey="peace-rss-theme"
        >
          <FontFamilyController />
          <TypeSizeController />
          <Notifications />
          <QueryProvider>
            <main>{children}</main>
          </QueryProvider>
          <div id="modal-root" />
        </ThemeProvider>
        <Analytics />
        <WebVitals />
        <ServiceWorker />
      </body>
    </html>
  );
}
