import type { Metadata, Viewport } from 'next';
import { SITE_URL } from '../lib/site';
import './globals.css';
import './hud.css';
import './ui.css';

const title = 'Harvest to Harbor: grow a Nigerian ginger farm';
const description = 'Dig your first ginger, dry it, grind it and ship it from Lagos to London. A free 3D farming game you play in your browser, no account needed.';

// The preview picture is app/opengraph-image.jpg, which Next adds by itself.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title, description,
  openGraph: { title, description, url: '/', siteName: 'Harvest to Harbor', type: 'website', locale: 'en_NG' },
  twitter: { card: 'summary_large_image', title, description },
};

// viewport-fit=cover lets the HUD use safe-area insets on notched phones.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0b100c' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
