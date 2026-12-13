'use client';
import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { api } from '@/lib/api';
import { Listing, User } from '@/lib/types';

interface AppContextValue {
  user: User | null; users: User[]; authVersion: number;
  switchUser: (id: number) => void; toast: (message: string) => void;
  wishlist: Set<number>; toggleWishlist: (id: number) => Promise<void>;
}
const AppContext = createContext<AppContextValue | null>(null);
export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [authVersion, setAuthVersion] = useState(0);
  const [wishlist, setWishlist] = useState<Set<number>>(new Set());
  const [notice, setNotice] = useState<{ message: string; id: number } | null>(null);
  const toast = useCallback((message: string) => setNotice({ message, id: Date.now() }), []);
  useEffect(() => {
    let live = true;
    Promise.all([api<User>('/me'), api<User[]>('/users'), api<Listing[]>('/wishlist')])
      .then(([me, all, saved]) => { if (live) { setUser(me); setUsers(all); setWishlist(new Set(saved.map(l => l.id))); } })
      .catch(() => { if (live) toast('Cannot reach the server. Please make sure the FastAPI backend is running.'); });
    return () => { live = false; };
  }, [authVersion, toast]);
  useEffect(() => { if (notice) { const t = setTimeout(() => setNotice(null), 4500); return () => clearTimeout(t); } }, [notice]);
  const switchUser = (id: number) => {
    localStorage.setItem('airbnb-user', String(id));
    setUser(users.find(u => u.id === id) || null); setWishlist(new Set());
    setAuthVersion(v => v + 1); toast('Demo profile switched');
  };
  const toggleWishlist = async (id: number) => {
    const saved = wishlist.has(id);
    try {
      await api(`/wishlist/${id}`, { method: saved ? 'DELETE' : 'POST' });
      setWishlist(previous => { const next = new Set(previous); if (saved) next.delete(id); else next.add(id); return next; });
      toast(saved ? 'Removed from your wishlist' : 'Saved to your wishlist');
    } catch (error) { toast((error as Error).message); }
  };
  return <AppContext.Provider value={{ user, users, authVersion, switchUser, toast, wishlist, toggleWishlist }}>
    {children}
    {notice && <div className="toast" role="status"><span className="toast-check"><Check size={17}/></span>{notice.message}<button aria-label="Dismiss notification" onClick={() => setNotice(null)}><X size={17}/></button></div>}
  </AppContext.Provider>;
}
export function useApp() { const ctx = useContext(AppContext); if (!ctx) throw new Error('AppProvider is missing'); return ctx; }
