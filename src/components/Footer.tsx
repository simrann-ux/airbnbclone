'use client';
import Link from 'next/link';
import { Globe, Instagram } from 'lucide-react';
import { useState } from 'react';
import { useApp } from './AppProvider';
const destinations = [ ['Canmore', 'Pet-friendly rentals'], ['Benalmádena', 'Flat rentals'], ['Marbella', 'Beachfront rentals'], ['Mijas', 'House rentals'], ['Prescott', 'Cabin rentals'], ['Scottsdale', 'Holiday rentals'], ['Tucson', 'Apartment rentals'], ['Jasper', 'Cabin rentals'], ['Mountain View', 'House rentals'], ['Devonport', 'Cottage rentals'], ['Mallacoota', 'Beach house rentals'], ['Ibiza', 'Holiday rentals'] ];
export default function Footer({ inspiration = false }: { inspiration?: boolean }) {
  const { toast } = useApp(); const [tab, setTab] = useState('Popular');
  const soon = (label: string) => toast(`${label} is a placeholder in this assignment demo.`);
  return <footer className="site-footer">{inspiration && <section className="inspiration footer-shell"><h2>Inspiration for future getaways</h2><div className="inspiration-tabs">{['Popular', 'Arts & culture', 'Beach', 'Mountains', 'Outdoors', 'Things to do'].map(t => <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>)}</div><div className="destination-links">{(tab === 'Popular' ? destinations : tab === 'Beach' ? [['Goa','Beachfront rentals'],['Alibaug','Villa rentals'],['Mumbai','Sea-view apartments'],['Marbella','Beach house rentals'],['Ibiza','Holiday rentals'],['Mijas','House rentals']] : tab === 'Mountains' || tab === 'Outdoors' ? [['Manali','Mountain cabins'],['Lonavala','Countryside villas'],['Canmore','Cabin rentals'],['Jasper','Mountain getaways'],['Prescott','Cottage rentals'],['Devonport','House rentals']] : [['Jaipur','Heritage homes'],['Udaipur','Lake-view stays'],['Mumbai','City apartments'],['Goa','Local experiences'],['Scottsdale','Holiday rentals'],['Tucson','Apartment rentals']]).map(([city, type]) => <Link key={city} href={`/?location=${encodeURIComponent(city)}`}><strong>{city}</strong><span>{type}</span></Link>)}</div></section>}
    <div className="footer-shell footer-columns">{[
      ['Support','Help Centre','StayProtect','Anti-discrimination','Disability support','Cancellation options','Report neighbourhood concern'],
      ['Hosting','Host your home','StayProtect for Hosts','Hosting resources','Community forum','Hosting responsibly','Join a free Hosting class','Find a co-host'],
      ['StayScape','2026 Summer Release','Newsroom','Careers','Investors','StayScape.org community stays'],
    ].map(([heading, ...items]) => <div key={heading}><h3>{heading}</h3>{items.map(item => item === 'Host your home' ? <Link key={item} href="/hosting">{item}</Link> : <button key={item} onClick={() => soon(item)}>{item}</button>)}</div>)}</div>
    <div className="footer-shell footer-bottom"><div>© 2026 StayScape <span>·</span><button onClick={() => soon('Privacy')}>Privacy</button><span>·</span><button onClick={() => soon('Terms')}>Terms</button><span>·</span><span className="educational-label">Educational home-sharing demo</span></div><div className="footer-social"><Globe size={16}/><strong>English (IN)</strong><strong>₹ INR</strong><button aria-label="Social links" onClick={() => soon('Social links')}><Instagram size={19}/></button></div></div>
  </footer>;
}
