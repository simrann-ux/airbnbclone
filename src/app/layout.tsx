import type { Metadata } from 'next';
import { AppProvider } from '@/components/AppProvider';
import './globals.css';
export const metadata: Metadata = {
  title: 'StayScape · Educational Home-Sharing Marketplace Demo',
  description: 'Educational full-stack home-sharing marketplace demo exploring stays across India. Not affiliated with Airbnb.',
  icons: { icon: '/icon.svg' },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-IN"><body><a className="skip-link" href="#main-content">Skip to content</a><AppProvider><div id="main-content">{children}</div></AppProvider></body></html>;
}
