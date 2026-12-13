'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, BedDouble, CalendarDays, Check, ChevronRight, House, ImagePlus, LoaderCircle, MapPin, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Modal } from '@/components/Modal';
import { useApp } from '@/components/AppProvider';
import { api, money, photo, prettyDate } from '@/lib/api';
import type { Booking, Listing } from '@/lib/types';
import './hosting.css';

const CATEGORIES = ['Beachfront', 'Cabins', 'Amazing views', 'Countryside', 'Design', 'Luxe', 'Pools'];
const PROPERTY_TYPES = ['Villa', 'Apartment', 'Cottage', 'Cabin', 'House'];
const AMENITIES = ['Wifi', 'Kitchen', 'Free parking', 'Air conditioning', 'Pool', 'Washer', 'TV', 'Hot tub'];

type ListingInput = Pick<Listing, 'title' | 'description' | 'location' | 'city' | 'state' | 'country' | 'property_type' | 'category' | 'price_per_night' | 'cleaning_fee' | 'service_fee_percent' | 'max_guests' | 'bedrooms' | 'beds' | 'bathrooms' | 'amenities' | 'photos' | 'latitude' | 'longitude'>;
type FormValues = Record<keyof ListingInput, string>;
type FormErrors = Partial<Record<keyof FormValues, string>>;
type HostingTab = 'listings' | 'reservations';

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function isPhotoUrl(value: string) {
  try { return ['https:', 'http:'].includes(new URL(value).protocol); } catch { return false; }
}

function splitAmenities(value: string) {
  return Array.from(new Set(value.split(/[,\n]/).map(item => item.trim()).filter(Boolean)));
}

function initialValues(listing?: Listing): FormValues {
  return {
    title: listing?.title ?? '', description: listing?.description ?? '',
    location: listing?.location ?? '', city: listing?.city ?? '', state: listing?.state ?? '', country: listing?.country ?? 'India',
    property_type: listing?.property_type ?? 'House', category: listing?.category ?? 'Countryside',
    price_per_night: listing ? String(listing.price_per_night) : '', cleaning_fee: String(listing?.cleaning_fee ?? 0),
    service_fee_percent: String(listing?.service_fee_percent ?? 12), max_guests: String(listing?.max_guests ?? 2),
    bedrooms: String(listing?.bedrooms ?? 1), beds: String(listing?.beds ?? 1), bathrooms: String(listing?.bathrooms ?? 1),
    amenities: listing?.amenities.join(', ') ?? '', photos: listing?.photos.join('\n') ?? '',
    latitude: listing ? String(listing.latitude) : '', longitude: listing ? String(listing.longitude) : '',
  };
}

function validateListing(values: FormValues): FormErrors {
  const errors: FormErrors = {};
  const required: (keyof FormValues)[] = ['title', 'description', 'location', 'city', 'country', 'property_type', 'category'];
  for (const field of required) if (!values[field].trim()) errors[field] = 'Please fill in this field.';
  const textLimits: { field: keyof FormValues; min: number; max: number }[] = [
    { field: 'title', min: 3, max: 140 }, { field: 'description', min: 10, max: 10000 },
    { field: 'city', min: 2, max: 100 }, { field: 'state', min: 0, max: 100 },
    { field: 'country', min: 2, max: 100 }, { field: 'location', min: 1, max: 200 },
  ];
  for (const { field, min, max } of textLimits) {
    const length = values[field].trim().length;
    if (!errors[field] && (length < min || length > max)) errors[field] = `Use ${min}–${max} characters.`;
  }
  const numbers: { field: keyof FormValues; min: number; max?: number; integer?: boolean }[] = [
    { field: 'price_per_night', min: 0.01, max: 10000000 }, { field: 'cleaning_fee', min: 0, max: 10000000 },
    { field: 'service_fee_percent', min: 0, max: 100 }, { field: 'max_guests', min: 1, max: 64, integer: true },
    { field: 'bedrooms', min: 0, max: 50, integer: true }, { field: 'beds', min: 1, max: 100, integer: true },
    { field: 'bathrooms', min: 0.5, max: 50 }, { field: 'latitude', min: -90, max: 90 }, { field: 'longitude', min: -180, max: 180 },
  ];
  for (const { field, min, max, integer } of numbers) {
    const value = Number(values[field]);
    if (!values[field].trim() || !Number.isFinite(value)) errors[field] = 'Enter a valid number.';
    else if (value < min || (max !== undefined && value > max)) errors[field] = max === undefined ? `Must be at least ${min}.` : `Must be between ${min} and ${max}.`;
    else if (integer && !Number.isInteger(value)) errors[field] = 'Enter a whole number.';
  }
  const urls = values.photos.split('\n').map(url => url.trim()).filter(Boolean);
  if (!urls.length) errors.photos = 'Add at least one photo URL.';
  else if (urls.some(url => !isPhotoUrl(url))) errors.photos = 'Use a complete http:// or https:// URL on each line.';
  else if (urls.length > 20) errors.photos = 'Add no more than 20 photos.';
  else if (urls.some(url => url.length > 2000)) errors.photos = 'Photo URLs must be at most 2,000 characters.';
  const amenities = splitAmenities(values.amenities);
  if (amenities.length > 50) errors.amenities = 'Add no more than 50 amenities.';
  else if (amenities.some(amenity => amenity.length > 80)) errors.amenities = 'Each amenity must be at most 80 characters.';
  return errors;
}

function toListingInput(values: FormValues): ListingInput {
  return {
    title: values.title.trim(), description: values.description.trim(), location: values.location.trim(),
    city: values.city.trim(), state: values.state.trim(), country: values.country.trim(),
    property_type: values.property_type, category: values.category,
    price_per_night: Number(values.price_per_night), cleaning_fee: Number(values.cleaning_fee),
    service_fee_percent: Number(values.service_fee_percent), max_guests: Number(values.max_guests),
    bedrooms: Number(values.bedrooms), beds: Number(values.beds), bathrooms: Number(values.bathrooms),
    latitude: Number(values.latitude), longitude: Number(values.longitude),
    amenities: splitAmenities(values.amenities), photos: Array.from(new Set(values.photos.split('\n').map(url => url.trim()).filter(Boolean))),
  };
}

function StayPhoto({ src, alt, className = '' }: { src?: string; alt: string; className?: string }) {
  return <div className={`host-photo ${className}`}>
    <House className="host-photo-placeholder" size={32} aria-hidden="true" />
    {src && <img key={src} src={photo(src, 800)} alt={alt} loading="lazy" onError={event => { event.currentTarget.style.display = 'none'; }} />}
  </div>;
}

function ListingEditor({ listing, onClose, onSave }: { listing?: Listing; onClose: () => void; onSave: (input: ListingInput) => Promise<void> }) {
  const [values, setValues] = useState<FormValues>(() => initialValues(listing));
  const [errors, setErrors] = useState<FormErrors>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const previews = values.photos.split('\n').map(url => url.trim()).filter(isPhotoUrl);
  const selectedAmenities = splitAmenities(values.amenities);

  function update(field: keyof FormValues, value: string) {
    setValues(previous => ({ ...previous, [field]: value }));
    setErrors(previous => ({ ...previous, [field]: undefined }));
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const nextErrors = validateListing(values);
    setErrors(nextErrors);
    const firstError = Object.keys(nextErrors)[0];
    if (firstError) {
      setError('A few details need your attention. Check the highlighted fields below.');
      formRef.current?.querySelector<HTMLElement>(`[name="${firstError}"]`)?.focus();
      return;
    }
    lock.current = true;
    setSaving(true);
    setError('');
    try { await onSave(toListingInput(values)); }
    catch (err) {
      setError(messageOf(err));
      requestAnimationFrame(() => formRef.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' }));
    }
    finally { lock.current = false; setSaving(false); }
  }

  function input(field: keyof FormValues, label: string, options: { type?: string; placeholder?: string; min?: number; max?: number; step?: string; required?: boolean; full?: boolean; hint?: string } = {}) {
    return <label className={`form-field ${options.full ? 'full-width' : ''}`} htmlFor={`host-${field}`}>
      <span>{label}{options.required !== false && <span className="host-required" aria-hidden="true"> *</span>}</span>
      <input id={`host-${field}`} name={field} className={`form-input ${errors[field] ? 'host-input-error' : ''}`} type={options.type ?? 'text'}
        value={values[field]} onChange={event => update(field, event.target.value)} placeholder={options.placeholder}
        min={options.min} max={options.max} step={options.step} required={options.required !== false}
        aria-invalid={!!errors[field]} aria-describedby={errors[field] ? `host-${field}-error` : options.hint ? `host-${field}-hint` : undefined} />
      {errors[field] ? <span className="host-field-error" id={`host-${field}-error`}>{errors[field]}</span> : options.hint && <span className="host-field-hint" id={`host-${field}-hint`}>{options.hint}</span>}
    </label>;
  }

  return <Modal title={listing ? 'Edit your listing' : 'Create a new listing'} wide onClose={() => { if (!lock.current) onClose(); }}>
    <form ref={formRef} onSubmit={submit} noValidate className="host-editor" aria-busy={saving}>
      <div className="host-editor-intro"><span className="host-editor-icon"><House size={23} /></span><div><h3>{listing ? 'Make your place shine' : 'Your next chapter starts here'}</h3><p>Share the details that make your place special. Fields marked * are required.</p></div></div>
      {error && <div className="error-banner host-form-error" role="alert">{error}</div>}
      <fieldset className="host-form-fields" disabled={saving}>
        <section className="host-form-section" aria-labelledby="host-basics-title">
          <div className="host-form-section-heading"><span>01</span><div><h3 id="host-basics-title">The essentials</h3><p>Give guests a feel for your place.</p></div></div>
          <div className="field-grid">
            {input('title', 'Listing title', { placeholder: 'A peaceful hideaway with a mountain view', full: true })}
            <label className="form-field full-width" htmlFor="host-description"><span>Description <span className="host-required">*</span></span><textarea id="host-description" name="description" className={`form-input ${errors.description ? 'host-input-error' : ''}`} rows={4} placeholder="What will guests love about staying here?" value={values.description} onChange={event => update('description', event.target.value)} required aria-invalid={!!errors.description} aria-describedby={errors.description ? 'host-description-error' : undefined} />{errors.description && <span className="host-field-error" id="host-description-error">{errors.description}</span>}</label>
            <label className="form-field" htmlFor="host-property_type"><span>Property type <span className="host-required">*</span></span><select className="form-input" id="host-property_type" name="property_type" value={values.property_type} onChange={event => update('property_type', event.target.value)} required>{Array.from(new Set([...PROPERTY_TYPES, values.property_type])).map(type => <option key={type}>{type}</option>)}</select></label>
            <label className="form-field" htmlFor="host-category"><span>Category <span className="host-required">*</span></span><select className="form-input" id="host-category" name="category" value={values.category} onChange={event => update('category', event.target.value)} required>{Array.from(new Set([...CATEGORIES, values.category])).map(category => <option key={category}>{category}</option>)}</select></label>
          </div>
        </section>
        <section className="host-form-section" aria-labelledby="host-location-title">
          <div className="host-form-section-heading"><span>02</span><div><h3 id="host-location-title">Where guests will stay</h3><p>A great stay begins with the right location.</p></div></div>
          <div className="field-grid">
            {input('location', 'Location / neighbourhood', { placeholder: 'e.g. Assagao, Goa', full: true })}
            {input('city', 'City', { placeholder: 'e.g. Assagao' })}
            {input('state', 'State / region', { placeholder: 'e.g. Goa', required: false })}
            {input('country', 'Country')}
            <div className="host-coordinate-note"><MapPin size={18} /><span>Add coordinates to place your stay accurately on the map.</span></div>
            {input('latitude', 'Latitude', { type: 'number', min: -90, max: 90, step: 'any', placeholder: 'e.g. 15.6010' })}
            {input('longitude', 'Longitude', { type: 'number', min: -180, max: 180, step: 'any', placeholder: 'e.g. 73.7740' })}
          </div>
        </section>
        <section className="host-form-section" aria-labelledby="host-space-title">
          <div className="host-form-section-heading"><span>03</span><div><h3 id="host-space-title">Room for everyone</h3><p>Let guests know what to expect.</p></div></div>
          <div className="field-grid">
            {input('max_guests', 'Maximum guests', { type: 'number', min: 1, step: '1' })}
            {input('bedrooms', 'Bedrooms', { type: 'number', min: 0, step: '1' })}
            {input('beds', 'Beds', { type: 'number', min: 1, step: '1' })}
            {input('bathrooms', 'Bathrooms', { type: 'number', min: 0.5, step: '0.5' })}
            <label className="form-field full-width" htmlFor="host-amenities"><span>Amenities</span><textarea className={`form-input ${errors.amenities ? 'host-input-error' : ''}`} id="host-amenities" name="amenities" rows={2} value={values.amenities} onChange={event => update('amenities', event.target.value)} placeholder="Wifi, Kitchen, Free parking…" aria-invalid={!!errors.amenities} aria-describedby={errors.amenities ? 'host-amenities-error' : 'host-amenities-hint'} />{errors.amenities ? <span className="host-field-error" id="host-amenities-error">{errors.amenities}</span> : <span className="host-field-hint" id="host-amenities-hint">Separate amenities with commas or new lines, or choose below.</span>}</label>
            <div className="host-amenity-options full-width">{AMENITIES.map(amenity => <button key={amenity} type="button" className={`host-amenity ${selectedAmenities.includes(amenity) ? 'is-selected' : ''}`} aria-pressed={selectedAmenities.includes(amenity)} onClick={() => update('amenities', (selectedAmenities.includes(amenity) ? selectedAmenities.filter(item => item !== amenity) : [...selectedAmenities, amenity]).join(', '))}>{selectedAmenities.includes(amenity) ? <Check size={13} /> : <Plus size={13} />}{amenity}</button>)}</div>
          </div>
        </section>
        <section className="host-form-section" aria-labelledby="host-price-title">
          <div className="host-form-section-heading"><span>04</span><div><h3 id="host-price-title">Set your price</h3><p>All prices are in Indian rupees (INR).</p></div></div>
          <div className="field-grid">
            {input('price_per_night', 'Price per night (₹)', { type: 'number', min: 0.01, max: 10000000, step: '0.01', placeholder: '5000' })}
            {input('cleaning_fee', 'Cleaning fee (₹)', { type: 'number', min: 0, step: '0.01' })}
            {input('service_fee_percent', 'Service fee (%)', { type: 'number', min: 0, max: 100, step: '0.01', hint: 'A percentage of the nightly subtotal.' })}
          </div>
        </section>
        <section className="host-form-section" aria-labelledby="host-photos-title">
          <div className="host-form-section-heading"><span>05</span><div><h3 id="host-photos-title">Picture the stay</h3><p>A few great photos can make all the difference.</p></div></div>
          <label className="form-field" htmlFor="host-photos"><span>Photo URLs <span className="host-required">*</span></span><textarea className={`form-input host-photo-input ${errors.photos ? 'host-input-error' : ''}`} id="host-photos" name="photos" rows={4} value={values.photos} onChange={event => update('photos', event.target.value)} placeholder={'https://images.unsplash.com/your-photo\nhttps://example.com/another-photo.jpg'} required aria-invalid={!!errors.photos} aria-describedby={errors.photos ? 'host-photos-error' : 'host-photos-hint'} />{errors.photos ? <span className="host-field-error" id="host-photos-error">{errors.photos}</span> : <span className="host-field-hint" id="host-photos-hint">Add a direct image URL on each line. Your first photo is the cover.</span>}</label>
          {previews.length > 0 ? <div className="host-photo-previews">{previews.slice(0, 4).map((url, index) => <div className="host-preview" key={`${url}-${index}`}><StayPhoto src={url} alt={`Listing photo preview ${index + 1}`} />{index === 0 && <span className="host-cover-label">Cover photo</span>}{index === 3 && previews.length > 4 && <span className="host-more-photos">+{previews.length - 4}</span>}</div>)}</div> : <div className="host-photo-empty"><ImagePlus size={27} /><span>Your photo previews will appear here</span></div>}
        </section>
      </fieldset>
      <div className="host-editor-footer"><button className="text-button" type="button" disabled={saving} onClick={onClose}>Cancel</button><button className="primary-button host-save-button" type="submit" disabled={saving}>{saving ? <><LoaderCircle size={17} className="host-spin" />Saving…</> : <>{listing ? 'Save changes' : 'Publish listing'}<ArrowRight size={17} /></>}</button></div>
    </form>
  </Modal>;
}

function DeleteListingDialog({ listing, onClose, onDelete }: { listing: Listing; onClose: () => void; onDelete: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function remove() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await onDelete(); } catch (err) { setError(messageOf(err)); }
    finally { lock.current = false; setBusy(false); }
  }
  return <Modal title="Delete this listing?" onClose={() => { if (!lock.current) onClose(); }}>
    <div className="host-delete-content"><div className="host-delete-icon"><Trash2 size={25} /></div><h3>A little goodbye to your place</h3><p>This will permanently remove <strong>{listing.title}</strong> from your listings. This action can’t be undone.</p><div className="host-delete-preview"><StayPhoto src={listing.photos[0]} alt={listing.title} /><div><strong>{listing.title}</strong><span>{listing.location || `${listing.city}, ${listing.country}`}</span></div></div>{error && <div className="error-banner" role="alert">{error}</div>}<div className="host-delete-actions"><button type="button" className="outline-button" onClick={onClose} disabled={busy}>Keep listing</button><button type="button" className="host-delete-button" onClick={remove} disabled={busy}>{busy ? <><LoaderCircle size={16} className="host-spin" />Deleting…</> : 'Delete listing'}</button></div></div>
  </Modal>;
}

function HostingSkeleton() {
  return <div className="host-listing-grid" aria-label="Loading your hosting details" role="status">{[0, 1, 2].map(item => <div className="host-skeleton-card" key={item}><div className="host-skeleton-image" /><div className="host-skeleton-line" /><div className="host-skeleton-line host-skeleton-short" /><div className="host-skeleton-line host-skeleton-bottom" /></div>)}<span className="host-visually-hidden">Loading…</span></div>;
}

export default function HostingPage() {
  const { user, authVersion, toast } = useApp();
  const [tab, setTab] = useState<HostingTab>('listings');
  const [listings, setListings] = useState<Listing[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [listingsError, setListingsError] = useState('');
  const [bookingsError, setBookingsError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [editor, setEditor] = useState<{ listing?: Listing } | null>(null);
  const [deleting, setDeleting] = useState<Listing | null>(null);
  const [search, setSearch] = useState('');
  const userId = user?.id;
  const canHost = !!user;
  const identity = `${authVersion}:${userId}`;
  const identityRef = useRef(identity);
  identityRef.current = identity;

  useEffect(() => { setEditor(null); setDeleting(null); setSearch(''); }, [authVersion, userId]);

  useEffect(() => {
    const controller = new AbortController();
    setListings([]); setBookings([]); setListingsError(''); setBookingsError('');
    if (!canHost) { setLoading(!userId); return () => controller.abort(); }
    setLoading(true);
    Promise.allSettled([
      api<Listing[]>('/host/listings', { signal: controller.signal }),
      api<Booking[]>('/host/bookings', { signal: controller.signal }),
    ]).then(([listingResult, bookingResult]) => {
      if (controller.signal.aborted) return;
      if (listingResult.status === 'fulfilled') setListings(listingResult.value); else setListingsError(messageOf(listingResult.reason));
      if (bookingResult.status === 'fulfilled') setBookings(bookingResult.value); else setBookingsError(messageOf(bookingResult.reason));
      setLoading(false);
    });
    return () => controller.abort();
  }, [canHost, userId, authVersion, refresh]);

  async function saveListing(input: ListingInput) {
    const currentIdentity = identity;
    const editing = editor?.listing;
    const saved = await api<Listing>(editing ? `/listings/${editing.id}` : '/listings', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(input) });
    if (identityRef.current !== currentIdentity) return;
    setListings(previous => editing ? previous.map(item => item.id === saved.id ? saved : item) : [saved, ...previous]);
    setBookings(previous => previous.map(booking => booking.listing_id === saved.id ? { ...booking, listing: saved } : booking));
    setEditor(null); setTab('listings'); setSearch('');
    toast(editing ? 'Your listing has been updated' : 'Your listing is live. Welcome to hosting!');
  }

  async function deleteListing() {
    if (!deleting) return;
    const currentIdentity = identity;
    const listing = deleting;
    await api(`/listings/${listing.id}`, { method: 'DELETE' });
    if (identityRef.current !== currentIdentity) return;
    setListings(previous => previous.filter(item => item.id !== listing.id));
    setDeleting(null); toast('Listing deleted');
  }

  const query = search.trim().toLowerCase();
  const visibleListings = listings.filter(listing => `${listing.title} ${listing.location} ${listing.city}`.toLowerCase().includes(query));
  const sortedBookings = [...bookings].sort((a, b) => b.check_in.localeCompare(a.check_in));
  const activeError = tab === 'listings' ? listingsError : bookingsError;

  return <div className="hosting-page">
    <Header compact />
    <main className="page-shell host-main">
      <div className="host-breadcrumb"><Link href="/">Explore</Link><ChevronRight size={13} /><span>Hosting</span></div>
      <div className="host-page-heading"><div><div className="host-eyebrow"><span />YOUR HOSTING SPACE</div><h1>Welcome to hosting<span className="host-heading-dot">.</span></h1><p>A little care. A memorable stay. Make it all happen here.</p></div>{canHost && <button type="button" className="primary-button host-new-button" onClick={() => setEditor({})}><Plus size={19} />New listing</button>}</div>
      {!user ? <HostingSkeleton /> : !canHost ? <section className="host-access-message empty-state"><span className="host-empty-icon"><House size={32} /></span><h2>A space for your next adventure</h2><p>You’re currently using a guest profile. Switch to a host profile in the account menu to manage listings and reservations.</p><Link href="/" className="outline-button">Explore places to stay<ArrowRight size={17} /></Link></section> : <>
        <div className="host-tabs" role="tablist" aria-label="Hosting sections"><button id="host-listings-tab" role="tab" aria-selected={tab === 'listings'} aria-controls="host-listings-panel" className={tab === 'listings' ? 'is-active' : ''} onClick={() => setTab('listings')}><House size={18} />Your listings</button><button id="host-reservations-tab" role="tab" aria-selected={tab === 'reservations'} aria-controls="host-reservations-panel" className={tab === 'reservations' ? 'is-active' : ''} onClick={() => setTab('reservations')}><CalendarDays size={18} />Reservations</button></div>
        <section id={`host-${tab}-panel`} role="tabpanel" aria-labelledby={`host-${tab}-tab`} className="host-tab-panel">
          <div className="host-panel-heading"><div><h2>{tab === 'listings' ? 'Your places, beautifully hosted' : 'Good stays start with a warm welcome'}</h2><p>{tab === 'listings' ? 'A home for every kind of getaway. Manage yours here.' : 'All your guest reservations, together in one place.'}</p></div>{!loading && tab === 'listings' && listings.length > 0 && <div className="host-search-wrap"><input type="search" aria-label="Search your listings" placeholder="Find a listing…" value={search} onChange={event => setSearch(event.target.value)} />{search && <button type="button" aria-label="Clear listing search" onClick={() => setSearch('')}><X size={15} /></button>}</div>}</div>
          {loading ? <HostingSkeleton /> : activeError ? <div className="error-banner host-load-error" role="alert"><p>{activeError}</p><button type="button" className="outline-button" onClick={() => setRefresh(value => value + 1)}><RefreshCw size={16} />Try again</button></div> : tab === 'listings' ? <>
            {listings.length === 0 ? <div className="empty-state host-empty-state"><span className="host-empty-icon"><House size={33} /></span><span className="host-eyebrow">GOOD THINGS START AT HOME</span><h3>Your first guest is out there</h3><p>Turn your place into someone’s favourite getaway.<br />Create your first listing and let the adventures begin.</p><button className="primary-button" onClick={() => setEditor({})}><Plus size={17} />Create your first listing</button></div> : visibleListings.length === 0 ? <div className="empty-state host-empty-state"><h3>No places match “{search}”</h3><p>Try a different title or location.</p><button className="text-button" onClick={() => setSearch('')}>Clear search</button></div> : <div className="host-listing-grid">{visibleListings.map(listing => <article className="host-listing-card" key={listing.id}>
              <div className="host-card-image"><StayPhoto src={listing.photos[0]} alt={listing.title} /><span className="host-listed-badge"><span />Listed</span><span className="host-property-badge">{listing.property_type}</span></div>
              <div className="host-card-content"><p className="host-card-location"><MapPin size={13} />{listing.location || `${listing.city}, ${listing.country}`}</p><h3>{listing.title}</h3><div className="host-card-details"><span><Users size={14} />{listing.max_guests} guests</span><span className="host-detail-dot">·</span><span><BedDouble size={15} />{listing.bedrooms} {listing.bedrooms === 1 ? 'bedroom' : 'bedrooms'}</span></div><div className="host-card-bottom"><div className="host-card-price"><strong>{money(listing.price_per_night)}</strong><span> / night</span></div><span className="host-card-category">{listing.category}</span></div><div className="host-card-actions"><button type="button" className="host-edit-button" onClick={() => setEditor({ listing })} aria-label={`Edit ${listing.title}`}><Pencil size={15} />Edit listing<ArrowRight size={15} /></button><button type="button" className="host-remove-button" onClick={() => setDeleting(listing)} aria-label={`Delete ${listing.title}`} title="Delete listing"><Trash2 size={16} /></button></div></div>
            </article>)}</div>}
            {listings.length > 0 && <div className="host-bottom-note"><ShieldCheck size={17} /><span>Thoughtful details make remarkable stays. Keep your listings up to date.</span></div>}
          </> : bookings.length === 0 ? <div className="empty-state host-empty-state"><span className="host-empty-icon"><CalendarDays size={33} /></span><h3>Your guestbook starts here</h3><p>When a guest books one of your places,<br />you’ll find their reservation right here.</p><button className="outline-button" onClick={() => setTab('listings')}>View your listings<ArrowRight size={17} /></button></div> : <div className="host-reservations">{sortedBookings.map(booking => <article className="host-reservation" key={booking.id}>
            <StayPhoto src={booking.listing.photos[0]} alt={booking.listing.title} className="host-reservation-photo" />
            <div className="host-reservation-main"><div className="host-reservation-top"><span className={`host-booking-status ${booking.status === 'confirmed' ? 'is-confirmed' : booking.status === 'cancelled' ? 'is-cancelled' : ''}`}>{booking.status.replaceAll('_', ' ')}</span><span className="host-confirmation">{booking.confirmation_code}</span></div><h3>{booking.listing.title}</h3><p className="host-reservation-location"><MapPin size={13} />{booking.listing.location || booking.listing.city}</p><div className="host-guest"><span className="host-guest-avatar">{(booking.guest_name || 'Guest').split(' ').map(name => name[0]).slice(0, 2).join('')}</span><span>{booking.guest_name || 'Guest'}<span className="host-guest-count"> · {booking.guests} {booking.guests === 1 ? 'guest' : 'guests'}</span></span></div></div>
            <div className="host-reservation-dates"><span className="host-reservation-label">Check-in → Check-out</span><strong>{prettyDate(booking.check_in)} – {prettyDate(booking.check_out, { day: 'numeric', month: 'short', year: 'numeric' })}</strong><span>{booking.nights} {booking.nights === 1 ? 'night' : 'nights'}</span></div><div className="host-reservation-total"><span className="host-reservation-label">Reservation total</span><strong>{money(booking.total)}</strong><span>Including fees</span></div>
          </article>)}</div>}
        </section>
      </>}
    </main>
    <Footer />
    {editor && canHost && <ListingEditor key={`${identity}-${editor.listing?.id ?? 'new'}`} listing={editor.listing} onClose={() => setEditor(null)} onSave={saveListing} />}
    {deleting && canHost && <DeleteListingDialog key={`${identity}-${deleting.id}`} listing={deleting} onClose={() => setDeleting(null)} onDelete={deleteListing} />}
  </div>;
}
