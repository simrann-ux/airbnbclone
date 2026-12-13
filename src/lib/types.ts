export interface User {
  id: number; name: string; avatar: string; is_host: boolean; joined_year: number; about: string;
}
export interface Listing {
  id: number; host_id: number; title: string; description: string; city: string; state: string; country: string;
  location: string; category: string; property_type: string; price_per_night: number; cleaning_fee: number;
  service_fee_percent: number; max_guests: number; bedrooms: number; beds: number; bathrooms: number;
  amenities: string[]; photos: string[]; rating: number; review_count: number; is_guest_favorite: boolean;
  is_superhost: boolean; latitude: number; longitude: number;
}
export interface ListingDetail extends Listing {
  host: User; reviews: { id: number; user_name: string; avatar: string; rating: number; comment: string; created_at: string }[];
  unavailable_dates: string[];
}
export interface Quote { nights: number; nightly_rate: number; subtotal: number; cleaning_fee: number; service_fee: number; total: number; currency: string }
export interface Booking {
  id: number; listing_id: number; user_id: number; check_in: string; check_out: string; guests: number; nights: number;
  subtotal: number; cleaning_fee: number; service_fee: number; total: number; status: string; confirmation_code: string;
  created_at: string; listing: Listing; guest_name: string;
}
export interface ListingResults { items: Listing[]; total: number; page: number; pages: number }
export interface SearchState { location: string; checkIn: string; checkOut: string; guests: number }
export interface Filters { min_price: string; max_price: string; property_type: string; amenities: string[]; category: string }
export const EMPTY_FILTERS: Filters = { min_price: '', max_price: '', property_type: '', amenities: [], category: '' };
