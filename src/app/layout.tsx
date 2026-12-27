import type { Metadata, Viewport } from 'next';
import './globals.css';
import { RegisterServiceWorker } from '@/components/RegisterServiceWorker';

export const metadata: Metadata = {
  title: 'CueStage — Dirección Musical, Setlists y ChordPro',
  description:
    'Gestión de repertorios, transposición en tiempo real y Stage Mode para directores musicales.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    shortcut: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/icon.svg', type: 'image/svg+xml' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'CueStage',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#2563eb' },
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
  ],
};

const themeInitScript = `
(function () {
  try {
    var raw = window.localStorage.getItem('cuestage:settings:v1');
    var pref = 'system';
    if (raw) {
      var parsed = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed === 'object' &&
        (parsed.themePreference === 'light' ||
          parsed.themePreference === 'dark' ||
          parsed.themePreference === 'system')
      ) {
        pref = parsed.themePreference;
      }
    }
    var systemDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = pref === 'system' ? (systemDark ? 'dark' : 'light') : pref;
    var root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.style.colorScheme = resolved;
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        style={{
          margin: 0,
          overflowX: 'clip',
          backgroundColor: 'var(--bg-page, #f4f6fa)',
          color: 'var(--text-primary, #0f172a)',
        }}
      >
        <RegisterServiceWorker />
        {children}
      </body>
    </html>
  );
}