import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CueStage — Dirección Musical, Setlists y ChordPro',
  description: 'Gestión de repertorios, transposición en tiempo real y Stage Mode para directores musicales.',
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