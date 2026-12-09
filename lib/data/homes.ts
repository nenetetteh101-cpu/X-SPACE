/**
 * Shape consumed by `components/homes/home-card.tsx`.
 *
 * Listings themselves now come from the `rooms` table (see
 * `lib/server/db/rooms.ts`); this module only defines the presentation type.
 */
export interface HomeListing {
  id: string;
  image: string;
  alt: string;
  category: string;
  title: string;
  landlord: string;
  listed: string;
  price: string;
  location: string;
  beds: number;
  baths: number;
}
