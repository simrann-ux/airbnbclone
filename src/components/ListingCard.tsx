'use client';
import Link from 'next/link';
import { Heart, Star, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Listing, SearchState } from '@/lib/types';
import { money, photo, dayCount } from '@/lib/api';
import { useApp } from './AppProvider';
export default function ListingCard({ listing, search, large = false }: { listing: Listing; search?: SearchState; large?: boolean }) {
  const { wishlist, toggleWishlist } = useApp(); const [index, setIndex] = useState(0); const [saving, setSaving] = useState(false);
  const params = new URLSearchParams();
  if (search?.checkIn) params.set('check_in', search.checkIn);
  if (search?.checkOut) params.set('check_out', search.checkOut);
  if (search?.guests) params.set('guests', String(search.guests));
  const nights = search?.checkIn && search.checkOut ? dayCount(search.checkIn, search.checkOut) : 2;
  return <article className={`listing-card ${large ? 'large-card' : ''}`}>
    <div className="card-photo-wrap"><Link href={`/rooms/${listing.id}${params.size ? '?' + params.toString() : ''}`} aria-label={`${listing.title} in ${listing.city}`} className="card-photo-link"><img className="card-photo" src={photo(listing.photos[index])} alt={listing.title} loading="lazy"/></Link>
      {listing.is_guest_favorite && <span className="favourite-badge">Guest favourite</span>}
      <button className={`heart-button ${wishlist.has(listing.id) ? 'saved' : ''}`} disabled={saving} aria-label={wishlist.has(listing.id) ? 'Remove from wishlist' : 'Save to wishlist'} aria-pressed={wishlist.has(listing.id)} onClick={async () => { setSaving(true); await toggleWishlist(listing.id); setSaving(false); }}><Heart size={25}/></button>
      {listing.photos.length > 1 && <><button aria-label="Previous photo" className="card-arrow card-arrow-left" onClick={() => setIndex((index - 1 + listing.photos.length) % listing.photos.length)}><ChevronLeft size={16}/></button><button aria-label="Next photo" className="card-arrow card-arrow-right" onClick={() => setIndex((index + 1) % listing.photos.length)}><ChevronRight size={16}/></button><div className="photo-dots">{listing.photos.slice(0, 5).map((_, i) => <span className={i === index ? 'current' : ''} key={i}/>)}</div></>}
    </div>
    <Link className="card-info" href={`/rooms/${listing.id}${params.size ? '?' + params.toString() : ''}`}><h3>{listing.property_type} in {listing.city}</h3>{large && <><p className="listing-subtitle">{listing.title}</p><p className="listing-subtitle">{listing.bedrooms} bedroom{listing.bedrooms !== 1 ? 's' : ''} · {listing.beds} bed{listing.beds !== 1 ? 's' : ''}</p></>}<div className="card-price-rating"><span><span className="price-amount">{money(listing.price_per_night * nights)}</span> for {nights} nights</span><span className="card-rating"><Star size={10} fill="currentColor" strokeWidth={0}/>{listing.rating ? listing.rating.toFixed(2) : 'New'}</span></div>{large && <p className="nightly-note">{money(listing.price_per_night)} / night · before taxes</p>}</Link>
  </article>;
}
export function CardSkeleton() { return <div className="listing-card skeleton-card"><div className="skeleton skeleton-photo"/><div className="skeleton skeleton-line"/><div className="skeleton skeleton-line short"/></div>; }
