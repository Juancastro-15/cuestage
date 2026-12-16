import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CueStage — Dirección Musical, Setlists y ChordPro',
  description: 'Gestión de repertorios, transposición en tiempo real y Stage Mode para directores musicales.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'CueStage',
  },
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}