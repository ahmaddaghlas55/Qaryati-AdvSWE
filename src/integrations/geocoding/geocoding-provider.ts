export interface GeocodeQuery {
  text: string;
  countryCode?: string;
  limit?: number;
}

export interface GeocodeResult {
  latitude: number;
  longitude: number;
  displayName: string;
}

export interface GeocodingProvider {
  geocode(query: GeocodeQuery): Promise<GeocodeResult[]>;
}
