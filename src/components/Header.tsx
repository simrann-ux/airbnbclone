'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Globe, Menu, Heart, Luggage, House, UserRound, LogIn, CircleHelp, ChevronRight } from 'lucide-react';
import { useApp } from './AppProvider';
import { Modal } from './Modal';
export function AirbnbLogo() {
  return <svg viewBox="0 0 32 34" fill="none" aria-hidden="true"><path d="M16 21.8c-3.4 4.6-6.1 8.7-9.8 8.7-4 0-5.7-3.7-4.2-7.4L12.3 3.5c1.5-3 5.8-3 7.4 0L30 23.1c1.6 3.7-.2 7.4-4.2 7.4-3.7 0-6.4-4.1-9.8-8.7Zm0 0c-2-2.5-4.1-5.1-4.1-7.3 0-5.1 8.2-5.1 8.2 0 0 2.2-2.1 4.8-4.1 7.3Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}
export default function Header({ compact = false }: { compact?: boolean }) {
  const { user, users, switchUser, toast } = useApp();
  const [menu, setMenu] = useState(false), [profiles, setProfiles] = useState(false), [locale, setLocale] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null); const path = usePathname();
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', key); };
  }, []);
  return <>
    <header className={`site-header ${compact ? 'header-compact' : ''}`}>
      <div className="header-inner">
        <Link href="/" className="brand" aria-label="Airbnb home"><AirbnbLogo/><span>airbnb</span></Link>
        {!compact ? <nav className="main-nav" aria-label="Main navigation">
          <Link className="nav-item active" href="/"><span className="nav-illustration house-illustration">🏡</span><span>Homes</span></Link>
          <button className="nav-item" onClick={() => toast('Experiences are coming soon. Find your next favourite stay in Homes.')}><span className="nav-illustration">🎈</span><span>Experiences</span><small>NEW</small></button>
          <button className="nav-item" onClick={() => toast('Services are coming soon. Explore our collection of homes.')}><span className="nav-illustration">🛎️</span><span>Services</span><small>NEW</small></button>
        </nav> : <Link href="/" className="compact-search">Anywhere <span/> Any week <span/> <span className="muted">Add guests</span><span className="mini-search">⌕</span></Link>}
        <div className="header-actions"><Link href={path.startsWith('/hosting') ? '/' : '/hosting'} className="host-link">{path.startsWith('/hosting') ? 'Switch to travelling' : 'Become a host'}</Link>
          <button className="icon-button locale-button" aria-label="Choose language and currency" onClick={() => setLocale(true)}><Globe size={19}/></button>
          <div className="account-menu-wrap" ref={menuRef}>
            <button className="menu-button" aria-label="Open account menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={19}/></button>
            {menu && <div className="account-dropdown"><div className="account-greeting">Hi, {user?.name.split(' ')[0] || 'traveller'}<small>Your next trip starts here</small></div>
              <Link onClick={() => setMenu(false)} href="/wishlists"><Heart size={18}/> Wishlists</Link>
              <Link onClick={() => setMenu(false)} href="/trips"><Luggage size={18}/> Trips</Link>
              <Link onClick={() => setMenu(false)} href="/hosting"><House size={18}/> Manage your listings</Link>
              <div className="menu-divider"/>
              <button onClick={() => { setProfiles(true); setMenu(false); }}><UserRound size={18}/> Switch demo profile</button>
              <button onClick={() => { toast('Need a hand? This is a local assignment demo. See the README for help.'); setMenu(false); }}><CircleHelp size={18}/> Help Centre</button>
            </div>}
          </div>
        </div>
      </div>
    </header>
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation"><Link className={path === '/' ? 'selected' : ''} href="/"><House size={21}/>Explore</Link><Link className={path === '/wishlists' ? 'selected' : ''} href="/wishlists"><Heart size={21}/>Wishlists</Link><Link className={path === '/trips' ? 'selected' : ''} href="/trips"><Luggage size={21}/>Trips</Link><button onClick={() => setProfiles(true)}><UserRound size={21}/>Profile</button></nav>
    {profiles && <Modal title="Switch demo profile" onClose={() => setProfiles(false)}><div className="modal-content"><h3>Make yourself at home</h3><p className="muted">Choose a seeded profile to explore guest and host features. No password needed in this demo.</p><div className="profile-options">{users.map(u => <button key={u.id} onClick={() => { switchUser(u.id); setProfiles(false); }} className={user?.id === u.id ? 'chosen' : ''}><img src={u.avatar} alt=""/><span><strong>{u.name}</strong><small>{u.is_host ? 'Host & traveller' : 'Traveller · can also host'}</small></span>{user?.id === u.id ? <span className="pill">Current</span> : <ChevronRight size={18}/>}</button>)}</div><p className="demo-note"><LogIn size={15}/> Demo authentication. Not a real Airbnb account.</p></div></Modal>}
    {locale && <Modal title="Language and region" onClose={() => setLocale(false)}><div className="modal-content"><h3>Choose a language and region</h3><button className="locale-choice" onClick={() => setLocale(false)}><strong>English</strong><span>India</span></button><h3>Currency</h3><button className="locale-choice" onClick={() => setLocale(false)}><strong>Indian rupee</strong><span>INR – ₹</span></button><p className="muted">This demo is localised for India.</p></div></Modal>}
  </>;
}
