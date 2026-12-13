'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Luggage, BadgeCheck, CalendarDays } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Modal } from '@/components/Modal';
import { useApp } from '@/components/AppProvider';
import { api, money, photo, prettyDate, dateISO } from '@/lib/api';
import { Booking } from '@/lib/types';
export default function TripsPage() {
  const { authVersion, toast } = useApp();
  const [bookings, setBookings] = useState<Booking[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [cancel, setCancel] = useState<Booking | null>(null), [busy, setBusy] = useState(false), [cancelError, setCancelError] = useState('');
  useEffect(() => { let live = true; setLoading(true); setError(''); api<Booking[]>('/bookings').then(data => { if (live) setBookings(data); }).catch(e => { if (live) setError(e.message); }).finally(() => { if (live) setLoading(false); }); return () => { live = false; }; }, [authVersion]);
  const today = dateISO(new Date());
  const upcoming = bookings.filter(b => b.status !== 'cancelled' && b.check_out > today);
  const past = bookings.filter(b => b.status === 'cancelled' || b.check_out <= today);
  async function cancelTrip() {
    if (!cancel || busy) return; setBusy(true); setCancelError('');
    try { const updated = await api<Booking>(`/bookings/${cancel.id}/cancel`, { method: 'POST' }); setBookings(previous => previous.map(b => b.id === updated.id ? updated : b)); setCancel(null); toast('Trip cancelled. These dates are available to other guests again.'); }
    catch (e) { setCancelError((e as Error).message); } finally { setBusy(false); }
  }
  function Card({ booking: b }: { booking: Booking }) {
    return <article className="trip-card"><div className="trip-card-top"><Link href={`/rooms/${b.listing.id}`}><img src={photo(b.listing.photos[0], 400)} alt={b.listing.title}/></Link><div><span className={`pill status-${b.status}`}>{b.status === 'confirmed' && <BadgeCheck size={12}/>} {b.status === 'cancelled' ? 'Cancelled' : b.check_out <= today ? 'Completed' : 'Confirmed'}</span><h3><Link href={`/rooms/${b.listing.id}`}>{b.listing.city}</Link></h3><p>{b.listing.title}</p><p>{prettyDate(b.check_in)} – {prettyDate(b.check_out, { day: 'numeric', month: 'short', year: 'numeric' })} · {b.guests} guest{b.guests !== 1 ? 's' : ''}</p></div></div><div className="trip-card-bottom"><div><small>{b.confirmation_code}</small><strong>{money(b.total)} total · {b.nights} nights</strong></div>{b.status !== 'cancelled' && b.check_in > today ? <button className="text-button" onClick={() => { setCancel(b); setCancelError(''); }}>Cancel reservation</button> : <Link href={`/rooms/${b.listing.id}`} className="text-button">View home</Link>}</div></article>;
  }
  return <><Header compact/><main className="page-shell account-page"><h1>Trips</h1><div className="account-intro"><h2>Your next chapter is out there</h2><p>A new place, a familiar feeling. All your getaways, in one place.</p></div>{loading ? <div className="page-loading">Gathering your adventures…</div> : error ? <div className="empty-state"><h2>We couldn’t load your trips</h2><p>{error}</p><button className="outline-button" onClick={() => window.location.reload()}>Try again</button></div> : <>{upcoming.length > 0 ? <section><h2>Upcoming reservations</h2><div className="trip-list">{upcoming.map(b => <Card key={b.id} booking={b}/>)}</div></section> : <div className="empty-state"><Luggage size={45} strokeWidth={1.3}/><h2>No trips booked… yet!</h2><p>Time to dust off your bags and start planning your next adventure.</p><Link href="/" className="outline-button">Start searching</Link></div>}{past.length > 0 && <section style={{ marginTop: 42 }}><h2>Past and cancelled trips</h2><div className="trip-list">{past.map(b => <Card key={b.id} booking={b}/>)}</div></section>}</>}</main><Footer/>
    {cancel && <Modal title="Cancel your reservation?" onClose={() => { if (!busy) setCancel(null); }}><div className="modal-content"><CalendarDays size={32} style={{ marginBottom: 18 }}/><h3>Change of plans?</h3><p className="muted">Your stay at {cancel.listing.title} from {prettyDate(cancel.check_in)} to {prettyDate(cancel.check_out)} will be cancelled. The dates will immediately become available to other guests.</p><div className="demo-payment-box" style={{ padding: 16, background: '#f7f7f7', borderRadius: 9 }}><strong>Full demo refund: {money(cancel.total)}</strong><p className="muted" style={{ marginTop: 6, fontSize: 12 }}>No real payment was taken, so no money needs to be refunded.</p></div>{cancelError && <p className="error-banner" style={{ marginTop: 18 }} role="alert">{cancelError}</p>}</div><div className="modal-actions"><button className="text-button" disabled={busy} onClick={() => setCancel(null)}>Keep reservation</button><button className="black-button" disabled={busy} onClick={cancelTrip}>{busy ? 'Cancelling…' : 'Cancel reservation'}</button></div></Modal>}
  </>;
}
