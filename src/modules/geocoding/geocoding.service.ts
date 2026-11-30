import type { GeocodeResult, GeocodingProvider } from '../../integrations/geocoding/geocoding-provider';
import { VillageService } from '../villages/villages.service';

export class GeocodingService {
  constructor(
    private readonly villages: VillageService,
    private readonly provider: GeocodingProvider,
  ) {}

  async suggest(slug: string, countryCode: 'PS' | undefined, limit: number): Promise<GeocodeResult[]> {
    const village = await this.villages.getBySlug(slug);
    const name = village.name.en ?? village.name.ar ?? village.slug;
    return this.provider.geocode({
      text: `${name}, Palestine`,
      countryCode: countryCode ?? 'PS',
      limit,
    });
  }
}
