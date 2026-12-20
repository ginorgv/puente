import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Header } from '@/components/Header';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';

export const metadata: Metadata = {
  title: 'Puente — El plan es la cita',
  description:
    'App de primeras citas entre Cuba y el mundo: planes, regalos y conversación con traducción.',
  manifest: '/manifest.webmanifest',
  applicationName: 'Puente',
  appleWebApp: { capable: true, title: 'Puente', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/icon-192.png', sizes: '192x192' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#F2EADD',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <Header />
        <main className="wrap">{children}</main>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
