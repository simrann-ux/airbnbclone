'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, SlidersHorizontal, Palmtree, Mountain, Waves, Trees, Sparkles, Castle, Fence, Map as MapIcon, LayoutGrid, SearchX, X } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import SearchBar from '@/components/SearchBar';
import ListingCard, { CardSkeleton } from '@/components/ListingCard';
import FiltersModal from '@/components/FiltersModal';
import { api, money } from '@/lib/api';
import { EMPTY_FILTERS, Filters, Listing, ListingResults, SearchState } from '@/lib/types';
import { useApp } from '@/components/AppProvider';
const categories = [{ name: 'All homes', icon: LayoutGrid }, { name: 'Beachfront', icon: Palmtree }, { name: 'Amazing views', icon: Mountain }, { name: 'Pools', icon: Waves }, { name: 'Countryside', icon: Fence }, { name: 'Cabins', icon: Trees }, { name: 'Design', icon: Sparkles }, { name: 'Luxe', icon: Castle }];
function ListingRow({ title, items, city, onCity }: { title: string; items: Listing[]; city: string; onCity: (city: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  return <section className="listing-section"><div className="section-title-row"><button className="section-title-link" onClick={() => onCity(city)}><h2>{title}</h2><ChevronRight size={21}/></button><div className="carousel-controls"><button aria-label={`Previous ${city} listings`} onClick={() => ref.current?.scrollBy({ left: -650, behavior: 'smooth' })}><ChevronLeft size={15}/></button><button aria-label={`More ${city} listings`} onClick={() => ref.current?.scrollBy({ left: 650, behavior: 'smooth' })}><ChevronRight size={15}/></button></div></div><div ref={ref} className="listing-carousel">{items.map(item => <ListingCard key={item.id} listing={item}/>)}</div></section>;
}
function Explore() {
  const router = useRouter(), params = useSearchParams(); const { toast } = useApp();
  const [search, setSearch] = useState<SearchState>({ location: '', checkIn: '', checkOut: '', guests: 0 });
  const [filters, setFilters] = useState<Filters>({ ...EMPTY_FILTERS });
  const [filterOpen, setFilterOpen] = useState(false), [map, setMap] = useState(false);
  const [home, setHome] = useState<Listing[]>([]), [results, setResults] = useState<ListingResults | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [sort, setSort] = useState('recommended'), [page, setPage] = useState(1);
  const location = params.get('location') || '', checkIn = params.get('check_in') || '', checkOut = params.get('check_out') || '', guests = Number(params.get('guests') || 0);
  const isFiltered = !!(location || checkIn || checkOut || guests || filters.category || filters.property_type || filters.min_price || filters.max_price || filters.amenities.length);
  const activeCount = [filters.min_price || filters.max_price, filters.property_type, ...filters.amenities].filter(Boolean).length;
  useEffect(() => { setSearch({ location, checkIn, checkOut, guests }); }, [location, checkIn, checkOut, guests]);
  useEffect(() => { setPage(1); }, [location, checkIn, checkOut, guests, filters, sort]);
  useEffect(() => {
    let live = true; setLoading(true); setError('');
    const query = new URLSearchParams({ limit: isFiltered ? '12' : '48', page: String(page), sort });
    if (location) query.set('location', location); if (checkIn) query.set('check_in', checkIn); if (checkOut) query.set('check_out', checkOut); if (guests) query.set('guests', String(guests));
    Object.entries(filters).forEach(([key, value]) => { const v = Array.isArray(value) ? value.join(',') : value; if (v) query.set(key, v); });
    api<ListingResults>(`/listings?${query}`).then(data => { if (live) { if (!isFiltered) setHome(data.items); setResults(data); } }).catch(e => { if (live) setError(e.message); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [location, checkIn, checkOut, guests, filters, sort, page, isFiltered]);
  function submit(value = search) {
    if (!!value.checkIn !== !!value.checkOut) { toast('Please choose both a check-in and checkout date.'); return; }
    if (value.checkIn && value.checkOut <= value.checkIn) { toast('Checkout must be after check-in.'); return; }
    const q = new URLSearchParams(); if (value.location.trim()) q.set('location', value.location.trim()); if (value.checkIn) q.set('check_in', value.checkIn); if (value.checkOut) q.set('check_out', value.checkOut); if (value.guests) q.set('guests', String(value.guests));
    setPage(1); router.push(q.size ? `/?${q}` : '/', { scroll: false });
  }
  const citySearch = (city: string) => { const next = { ...search, location: city }; setSearch(next); submit(next); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  return <><div className="explore-header"><Header/><div className="search-container"><SearchBar value={search} onChange={setSearch} onSearch={() => submit()}/></div></div>
    <main className="explore-main"><div className="category-toolbar"><div className="category-list">{categories.map(({ name, icon: Icon }) => <button key={name} className={(filters.category || 'All homes') === name ? 'selected' : ''} onClick={() => setFilters({ ...filters, category: name === 'All homes' ? '' : name })}><Icon size={20} strokeWidth={1.6}/><span>{name}</span></button>)}</div><button className={`filter-button ${activeCount ? 'has-filters' : ''}`} onClick={() => setFilterOpen(true)}><SlidersHorizontal size={15}/><span>Filters</span>{activeCount > 0 && <b>{activeCount}</b>}</button></div>
      {isFiltered && <div className="results-heading"><div><p className="eyebrow">FIND YOUR KIND OF GETAWAY</p><h1>{location ? `Stays in ${location}` : filters.category ? `${filters.category} stays` : 'Find your next stay'}</h1><p className="muted">{loading ? 'Finding your perfect place…' : `${results?.total || 0} homes`} · Prices before taxes and fees</p></div><label className="sort-label">Sort by <select aria-label="Sort listings" value={sort} onChange={e => setSort(e.target.value)}><option value="recommended">Recommended</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="rating">Top rated</option></select></label></div>}
      {error ? <div className="empty-state"><SearchX size={40}/><h2>We couldn’t load these stays</h2><p>{error}</p><p className="muted">Check that the backend is running on port 8000.</p><button className="outline-button" onClick={() => window.location.reload()}>Try again</button></div> : loading ? <div className="loading-sections"><h2 className="skeleton skeleton-heading"/><div className={isFiltered ? 'results-grid' : 'listing-carousel'}>{Array.from({ length: isFiltered ? 12 : 7 }, (_, i) => <CardSkeleton key={i}/>)}</div></div> : isFiltered ? <>
        {!results?.items.length ? <div className="empty-state"><SearchX size={42}/><h2>No exact matches</h2><p>Try a different destination, a wider price range or fewer filters.</p><button className="black-button" onClick={() => { setFilters({ ...EMPTY_FILTERS }); setSearch({ location: '', checkIn: '', checkOut: '', guests: 0 }); router.push('/'); }}>Clear search and filters</button></div> : <div className={map ? 'map-results-layout' : ''}><div className="results-grid">{results.items.map(item => <ListingCard key={item.id} listing={item} search={search} large/>)}</div>{map && <div className="static-map"><div className="map-water"/><div className="map-road road-one"/><div className="map-road road-two"/><span className="map-city">{location || 'India'}</span>{results.items.slice(0, 8).map((item, i) => <a className="map-pin" href={`/rooms/${item.id}`} key={item.id} style={{ left: `${18 + (i * 23) % 62}%`, top: `${15 + (i * 17) % 65}%` }}>{money(item.price_per_night)}</a>)}<span className="map-disclaimer">Illustrative map · not actual locations</span></div>}</div>}
        {results && results.pages > 1 && <nav className="pagination" aria-label="Results pages"><button aria-label="Previous page" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={18}/></button>{Array.from({ length: results.pages }, (_, i) => <button key={i} className={page === i + 1 ? 'selected' : ''} onClick={() => { setPage(i + 1); window.scrollTo({ top: 180, behavior: 'smooth' }); }}>{i + 1}</button>)}<button aria-label="Next page" disabled={page === results.pages} onClick={() => setPage(page + 1)}><ChevronRight size={18}/></button></nav>}
        {!!results?.items.length && <button className="map-toggle" onClick={() => setMap(!map)}>{map ? 'Show list' : 'Show map'}{map ? <LayoutGrid size={16}/> : <MapIcon size={16}/>}</button>}
      </> : <>{[{ city: 'Goa', title: 'Popular homes in Goa' }, { city: 'Lonavala', title: 'Weekend getaways in Lonavala' }, { city: 'Mumbai', title: 'Stay in Mumbai' }, { city: 'Alibaug', title: 'Homes in Alibaug' }].map(({ city, title }) => <ListingRow key={city} city={city} title={title} items={home.filter(l => l.city.toLowerCase().includes(city.toLowerCase()))} onCity={citySearch}/>)}<ListingRow title="A little further, a little different" city="" items={home.filter(l => !['Goa', 'Lonavala', 'Mumbai', 'Alibaug'].some(c => l.city.includes(c)))} onCity={() => setFilters({ ...filters, category: 'Amazing views' })}/><div className="explore-more"><h2>There’s a whole world out there</h2><p>Find a place that makes you feel right at home.</p><button className="black-button" onClick={() => { const next = { ...search, guests: 1 }; setSearch(next); submit(next); }}>Keep exploring</button></div></>}
    </main><Footer inspiration/>{filterOpen && <FiltersModal value={filters} onApply={setFilters} onClose={() => setFilterOpen(false)}/>}</>;
}
export default function Home() { return <Suspense fallback={<div className="page-loading">Finding your next getaway…</div>}><Explore/></Suspense>; }
