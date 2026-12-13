'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import ListingCard from '@/components/ListingCard';
import { useApp } from '@/components/AppProvider';
import { api } from '@/lib/api';
import { Listing } from '@/lib/types';
export default function WishlistsPage() {
  const { wishlist, authVersion } = useApp();
  const [listings, setListings] = useState<Listing[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState('');
  useEffect(() => { let live = true; setError(''); api<Listing[]>('/wishlist').then(data => { if (live) setListings(data); }).catch(e => { if (live) setError(e.message); }).finally(() => { if (live) setLoading(false); }); return () => { live = false; }; }, [wishlist, authVersion]);
  return <><Header compact/><main className="page-shell account-page"><h1>Wishlists</h1>{loading ? <div className="page-loading">Finding your favourites…</div> : error ? <div className="empty-state"><h2>We couldn’t load your wishlist</h2><p>{error}</p></div> : listings.length ? <><div className="wishlist-intro"><Heart size={32} strokeWidth={1.4}/><div><h2>Places you’re dreaming of</h2><p>{listings.length} saved home{listings.length !== 1 ? 's' : ''}. A little inspiration for your next escape.</p></div></div><div className="results-grid">{listings.map(l => <ListingCard key={l.id} listing={l} large/>)}</div></> : <div className="empty-state"><Heart size={46} strokeWidth={1.3}/><h2>Your next favourite place is waiting</h2><p>Tap the heart on any home to keep all your travel inspiration in one place.</p><Link href="/" className="black-button">Discover homes</Link></div>}</main><Footer/></>;
}
