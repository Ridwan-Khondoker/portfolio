// The public home page: what we do, a live look inside the app (anonymised, no money) and a contact form. Hosts sign in
// from here to their own machines; the full live dashboard is one click away.
import '../vending.css';
import '../landing.css';
import type { Metadata } from 'next';
import { currentUser } from '@/lib/server/auth';
import { appOrigin } from '@/lib/env';
import { landingData } from '@/lib/server/landing';
import { loadSettings } from '@/lib/server/settings';
import { Landing } from '@/components/landing/Landing';

export async function generateMetadata(): Promise<Metadata> {
  const { companyName } = await loadSettings();
  const title = `${companyName} Vending: a 24/7 mini market for your building`;
  const description = `${companyName} places smart vending coolers in buildings and businesses, free. We keep them stocked and running, and you share in what they sell.`;
  return {
    title: { absolute: title },
    description,
    metadataBase: new URL(appOrigin()),
    openGraph: { type: 'website', title, description, url: '/', siteName: `${companyName} Vending`, images: [{ url: '/images/vending/og-card.png', width: 1200, height: 630, alt: `A ${companyName} smart cooler` }] },
    twitter: { card: 'summary_large_image', title, description, images: ['/images/vending/og-card.png'] },
  };
}

export default async function Home() {
  const [user, data] = await Promise.all([currentUser(), landingData()]);
  return <Landing data={data} signedIn={!!user} host={new URL(appOrigin()).host} />;
}
