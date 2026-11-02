import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'LIFE STYLE PRO · Administración',
  description: 'Consola de control de LIFE STYLE PRO',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-PE">
      <body>{children}</body>
    </html>
  );
}
