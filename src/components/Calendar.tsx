'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, dateISO, prettyDate } from '@/lib/api';
interface Props { checkIn: string; checkOut: string; onChange: (start: string, end: string) => void; unavailable?: string[]; months?: number }
export default function Calendar({ checkIn, checkOut, onChange, unavailable = [], months = 2 }: Props) {
  const today = dateISO(new Date());
  const [view, setView] = useState(() => { const d = checkIn ? new Date(checkIn + 'T12:00:00') : new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const blocked = new Set(unavailable);
  const selectingEnd = !!checkIn && !checkOut;
  const rangeBlocked = (end: string) => { for (let d = checkIn; d < end; d = addDays(d, 1)) { if (blocked.has(d)) return true; } return false; };
  const select = (day: string) => {
    if (selectingEnd && day > checkIn && !rangeBlocked(day)) onChange(checkIn, day);
    else if (!blocked.has(day)) onChange(day, '');
  };
  return <div className="calendar">
    <div className="calendar-navigation"><button type="button" className="icon-button" aria-label="Previous month" disabled={view <= new Date(new Date().getFullYear(), new Date().getMonth(), 1)} onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}><ChevronLeft size={18}/></button><button type="button" className="icon-button" aria-label="Next month" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}><ChevronRight size={18}/></button></div>
    <div className={`calendar-months ${months === 1 ? 'single-month' : ''}`}>{Array.from({ length: months }, (_, index) => {
      const month = new Date(view.getFullYear(), view.getMonth() + index, 1);
      const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      const offset = (month.getDay() + 6) % 7;
      return <div className="calendar-month" key={month.toISOString()}><h3>{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h3><div className="calendar-week">{['M','T','W','T','F','S','S'].map((d, i) => <span key={i}>{d}</span>)}</div><div className="calendar-days">{Array.from({ length: offset }, (_, i) => <span key={`empty-${i}`}/>)}{Array.from({ length: days }, (_, i) => {
        const value = dateISO(new Date(month.getFullYear(), month.getMonth(), i + 1));
        const canCheckout = selectingEnd && value > checkIn && !rangeBlocked(value);
        const disabled = value < today || (blocked.has(value) && !canCheckout) || (selectingEnd && value > checkIn && !canCheckout);
        const selected = value === checkIn || value === checkOut;
        return <button type="button" key={value} disabled={disabled} aria-label={prettyDate(value, { day: 'numeric', month: 'long', year: 'numeric' })} aria-pressed={selected} className={`${selected ? 'selected' : ''} ${checkIn && checkOut && value > checkIn && value < checkOut ? 'in-range' : ''} ${blocked.has(value) && !canCheckout ? 'blocked' : ''}`} onClick={() => select(value)}>{i + 1}</button>;
      })}</div></div>;
    })}</div>
    <div className="calendar-footer"><span>{checkIn ? checkOut ? `${prettyDate(checkIn)} – ${prettyDate(checkOut)}` : 'Now choose your checkout date' : 'Choose your check-in date'}</span><button type="button" className="text-button" onClick={() => onChange('', '')}>Clear dates</button></div>
  </div>;
}
