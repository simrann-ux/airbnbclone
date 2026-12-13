'use client';
import { Suspense, use, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Star, CreditCard, ShieldCheck, Check, CalendarDays, Users, MapPin, LockKeyhole, BadgeCheck, ArrowRight } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { useApp } from '@/components/AppProvider';
import { api, money, photo, prettyDate } from '@/lib/api';
import { Booking, ListingDetail, Quote } from '@/lib/types';
import './checkout.css';
function Checkout({ id }: { id: string }) {
  const params = useSearchParams(); const { user, authVersion, toast } = useApp();
  const checkIn = params.get('check_in') || '', checkOut = params.get('check_out') || '', guests = Number(params.get('guests') || 1);
  const [room, setRoom] = useState<ListingDetail | null>(null), [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [payment, setPayment] = useState('card'), [booking, setBooking] = useState<Booking | null>(null);
  const [agreed, setAgreed] = useState(false); const submitted = useRef(false);
  useEffect(() => {
    let live = true; setError('');
    if (!checkIn || !checkOut) { setError('Choose your check-in and checkout dates before booking.'); return; }
    Promise.all([api<ListingDetail>(`/listings/${id}`), api<Quote>('/bookings/quote', { method: 'POST', body: JSON.stringify({ listing_id: Number(id), check_in: checkIn, check_out: checkOut, guests }) })])
      .then(([listing, cost]) => { if (live) { setRoom(listing); setQuote(cost); } }).catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [id, checkIn, checkOut, guests, authVersion]);
  async function confirm() {
    if (submitted.current || !agreed) return;
    submitted.current = true; setBusy(true); setError('');
    try {
      const result = await api<Booking>('/bookings', { method: 'POST', body: JSON.stringify({ listing_id: Number(id), check_in: checkIn, check_out: checkOut, guests, payment_method: payment }) });
      setBooking(result); toast('You’re booked! Your next getaway is on the calendar.'); window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setError((e as Error).message); submitted.current = false; } finally { setBusy(false); }
  }
  if (booking && room) return <><Header compact/><main className="confirmation-shell"><div className="confirmation-check"><Check size={35} strokeWidth={2.5}/></div><p className="eyebrow">A NEW MEMORY STARTS HERE</p><h1>You’re going to {room.city}!</h1><p className="confirmation-subtitle">Pack a little. Look forward to a lot. Your stay is confirmed.</p><div className="confirmation-card"><img className="confirmation-cover" src={photo(room.photos[0], 1100)} alt={room.title}/><div className="confirmation-details"><span className="pill status-confirmed"><BadgeCheck size={14}/> Booking confirmed</span><h2>{room.title}</h2><p><MapPin size={16}/>{room.location}, {room.city}</p><div className="confirmation-dates"><div><small>CHECK-IN</small><strong>{prettyDate(checkIn, { weekday: 'short', day: 'numeric', month: 'short' })}</strong><span>After 3:00 pm</span></div><ArrowRight size={21}/><div><small>CHECKOUT</small><strong>{prettyDate(checkOut, { weekday: 'short', day: 'numeric', month: 'short' })}</strong><span>Before 11:00 am</span></div></div><div className="confirmation-summary"><span>{guests} guest{guests !== 1 ? 's' : ''} · {booking.nights} nights</span><strong>{money(booking.total)} total</strong></div><div className="confirmation-code"><span>Confirmation code</span><strong>{booking.confirmation_code}</strong></div></div></div><p className="mock-payment-note"><ShieldCheck size={16}/>Demo booking · No real payment was taken</p><div className="confirmation-actions"><Link className="primary-button" href="/trips">View my trips</Link><Link className="outline-button" href="/">Keep exploring</Link></div></main><Footer/></>;
  return <><Header compact/><main className="checkout-shell"><div className="checkout-heading"><Link href={`/rooms/${id}?${params.toString()}`} className="icon-button" aria-label="Back to listing"><ChevronLeft size={25}/></Link><h1>Confirm and pay</h1></div>
    {error && (!room || !quote) ? <div className="empty-state"><CalendarDays size={38}/><h2>Let’s check your dates</h2><p>{error}</p><Link className="black-button" href={`/rooms/${id}`}>Back to listing</Link></div> : !room || !quote ? <div className="page-loading">Getting your trip ready…</div> : <div className="checkout-columns"><div className="checkout-content"><div className="booking-good-choice"><div><strong>This is a good one.</strong><p>{room.is_guest_favorite ? 'One of the most loved homes, according to guests.' : 'Your next great getaway is just a few clicks away.'}</p></div><MedalIllustration/></div>
      <section className="checkout-trip"><h2>Your trip</h2><div><span><strong>Dates</strong><p>{prettyDate(checkIn, { day: 'numeric', month: 'short' })} – {prettyDate(checkOut, { day: 'numeric', month: 'short', year: 'numeric' })}</p></span><Link className="text-button" href={`/rooms/${id}?${params.toString()}`}>Edit</Link></div><div><span><strong>Guests</strong><p>{guests} guest{guests !== 1 ? 's' : ''}</p></span><Link className="text-button" href={`/rooms/${id}?${params.toString()}`}>Edit</Link></div></section>
      <section className="checkout-payment"><div className="checkout-section-heading"><h2>Pay with</h2><div className="payment-logos"><span>VISA</span><span className="mastercard">●●</span><span>UPI</span></div></div><div className="payment-methods"><label className={payment === 'card' ? 'selected' : ''}><input type="radio" name="payment" checked={payment === 'card'} onChange={() => setPayment('card')}/><CreditCard size={21}/><span>Credit or debit card</span></label><label className={payment === 'upi' ? 'selected' : ''}><input type="radio" name="payment" checked={payment === 'upi'} onChange={() => setPayment('upi')}/><span className="upi-symbol">↗</span><span>UPI</span></label></div><div className="demo-payment-box"><LockKeyhole size={20}/><div><strong>Relax, it’s a demo checkout</strong><p>No card or bank details are needed. This confirms a real booking in the local database without charging you.</p></div></div></section>
      <section className="checkout-identity"><h2>Booking as</h2><div><img src={user?.avatar} alt=""/><span><strong>{user?.name || 'Demo traveller'}</strong><p>Your trip will appear in this profile’s My Trips.</p></span></div></section>
      <section className="checkout-cancellation"><h2>Cancellation policy</h2><p><strong>Free cancellation before check-in.</strong> If your plans change, you can cancel from My Trips. Your dates will become available to other guests.</p></section>
      <section className="checkout-ground-rules"><h2>Ground rules</h2><p>We ask every guest to remember a few simple things about what makes a great guest.</p><ul><li>Follow the house rules</li><li>Treat your host’s home like your own</li></ul></section>
      <div className="checkout-consent"><label><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)}/><span>I agree to the house rules and cancellation policy. I understand this is an educational demo with no real payment.</span></label>{error && <p className="error-banner" role="alert">{error}</p>}<button className="primary-button confirm-button" disabled={!agreed || busy} onClick={confirm}>{busy ? 'Confirming your stay…' : 'Confirm and pay'}</button><p className="secure-payment"><ShieldCheck size={14}/>Your booking is protected against overlapping reservations.</p></div>
    </div><aside className="checkout-summary"><div className="checkout-summary-home"><img src={photo(room.photos[0], 400)} alt={room.title}/><div><small>{room.property_type} in {room.city}</small><h3>{room.title}</h3><span><Star size={11} fill="currentColor"/> {room.rating || 'New'} <span className="muted">({room.review_count} reviews)</span>{room.is_superhost && <span> · Superhost</span>}</span></div></div><div className="checkout-price-details"><h2>Price details</h2><div><span>{money(quote.nightly_rate)} × {quote.nights} nights</span><span>{money(quote.subtotal)}</span></div><div><span>Cleaning fee</span><span>{money(quote.cleaning_fee)}</span></div><div><span>Airbnb service fee</span><span>{money(quote.service_fee)}</span></div></div><div className="checkout-total"><strong>Total <u>(INR)</u></strong><strong>{money(quote.total)}</strong></div><p className="checkout-price-note">Includes all demo fees. No additional taxes apply.</p></aside></div>}
  </main><Footer/></>;
}
function MedalIllustration() { return <div className="good-choice-icon"><BadgeCheck size={31} strokeWidth={1.5}/></div>; }
export default function BookingPage({ params }: { params: Promise<{ id: string }> }) { const { id } = use(params); return <Suspense fallback={<div className="page-loading">Getting your trip ready…</div>}><Checkout id={id}/></Suspense>; }
