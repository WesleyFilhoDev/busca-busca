export type RawPlace = {
  name: string;
  category: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  rating: number | null;
  reviewsCount: number;
  mapsUrl: string;
  placeKey: string;
};

export type SiteAnalysis = {
  reachable: boolean;
  finalUrl: string | null;
  responsive: boolean | null;
  outdated: boolean | null;
  instagramUrl: string | null;
  whatsappNumber: string | null;
  outdatedReasons: string[];
};
