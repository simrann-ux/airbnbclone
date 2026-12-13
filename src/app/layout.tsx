import type { Metadata } from 'next';
import { AppProvider } from '@/components/AppProvider';
import './globals.css';
export const metadata: Metadata = {
  title: 'Airbnb · Holiday rentals, cabins, beach houses & more',
  description: 'Find your next favourite place. Explore beautiful homes across India in this educational Airbnb marketplace demo.',
  icons: { icon: '/icon.svg' },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-IN"><body><a className="skip-link" href="#main-content">Skip to content</a><AppProvider><div id="main-content">{children}</div></AppProvider></body></html>;
}
