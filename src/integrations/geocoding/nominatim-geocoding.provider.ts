import { z } from 'zod';

import type { Cache } from '../../shared/cache/cache';
import { ValidationError } from '../../shared/errors/app-error';
import type {
  GeocodeQuery,
  GeocodeResult,
  GeocodingProvider,
} from './geocoding-provider';

const GEOCODING_CACHE_TTL_SECONDS = 24 * 60 * 60;
const REQUEST_INTERVAL_MS = 1000;
export const NOMINATIM_TIMEOUT_MS = 4000;

const querySchema = z.object({
  text: z.string().trim().min(1).max(500),
  countryCode: z.string().regex(/^[a-z]{2}$/i).optional(),
  limit: z.number().int().min(1).max(10).optional(),
});

const responseSchema = z.array(z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lon: z.coerce.number().finite().min(-180).max(180),
  display_name: z.string().trim().min(1),
}));

export type GeocodingFallbackReason =
  | 'rate_limit_budget'
  | 'timeout'
  | 'network_error'
  | 'http_error'
  | 'invalid_response';

export interface GeocodingFallbackHandler {
  onFallback(reason: GeocodingFallbackReason, error?: unknown): void;
}

export interface RequestThrottle {
  acquire(deadline: number): Promise<(() => void) | null>;
}

export interface TimerPort {
  setTimeout(
    callback: () => void,
    milliseconds: number,
  ): ReturnType<typeof setTimeout>;
  clearTimeout(timer: ReturnType<typeof setTimeout>): void;
}

export class SerialRequestThrottle implements RequestThrottle {
  private nextAllowedAt = 0;
  private queue: Promise<void> = Promise.resolve();
  private queuedRequests = 0;

  constructor(
    private readonly now: () => number = Date.now,
    private readonly sleep: (milliseconds: number) => Promise<void> = delay,
    private readonly timer: TimerPort = systemTimer,
  ) {}

  async acquire(deadline: number): Promise<(() => void) | null> {
    let release!: () => void;
    const previous = this.queue;
    const shouldWait = this.queuedRequests > 0;
    this.queuedRequests += 1;
    let released = false;
    this.queue = new Promise<void>((resolve) => {
      release = () => {
        if (released) return;
        released = true;
        this.queuedRequests -= 1;
        resolve();
      };
    });

    const remaining = deadline - this.now();
    if (remaining <= 0) {
      void previous.then(release);
      return null;
    }

    if (shouldWait) {
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const canProceed = await Promise.race([
        previous.then(() => true),
        new Promise<boolean>((resolve) => {
          timeout = this.timer.setTimeout(() => resolve(false), remaining);
        }),
      ]);
      if (timeout !== undefined) this.timer.clearTimeout(timeout);
      if (!canProceed) {
        void previous.then(release);
        return null;
      }
    }

    try {
      const waitMs = Math.max(0, this.nextAllowedAt - this.now());
      if (this.now() + waitMs >= deadline) {
        release();
        return null;
      }
      if (waitMs > 0) await this.sleep(waitMs);
      if (this.now() >= deadline) {
        release();
        return null;
      }
      this.nextAllowedAt = this.now() + REQUEST_INTERVAL_MS;
      let held = true;
      return () => {
        if (!held) return;
        held = false;
        release();
      };
    } catch (error) {
      release();
      throw error;
    }
  }

}

type NominatimRow = z.infer<typeof responseSchema>[number];

export interface NominatimGeocodingOptions {
  baseUrl: string;
  userAgent: string;
  cache: Cache;
  fallbackHandler: GeocodingFallbackHandler;
  fetcher?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  throttle?: RequestThrottle;
  timer?: TimerPort;
}

export class NominatimGeocodingProvider implements GeocodingProvider {
  private readonly fetcher: typeof fetch;
  private readonly now: () => number;
  private readonly timeoutMs: number;
  private readonly throttle: RequestThrottle;
  private readonly timer: TimerPort;

  constructor(private readonly options: NominatimGeocodingOptions) {
    if (!options.userAgent.trim()) {
      throw new Error('Nominatim requires an identifying User-Agent');
    }
    this.fetcher = options.fetcher ?? fetch;
    this.now = options.now ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? NOMINATIM_TIMEOUT_MS;
    this.throttle = options.throttle ?? processRequestThrottle;
    this.timer = options.timer ?? systemTimer;
  }

  async geocode(query: GeocodeQuery): Promise<GeocodeResult[]> {
    const parsedQuery = parseQuery(query);
    const normalizedText = parsedQuery.text.replace(/\s+/g, ' ').toLowerCase();
    const cacheKey = `nominatim:${JSON.stringify({
      text: normalizedText,
      countryCode: parsedQuery.countryCode?.toLowerCase() ?? null,
      limit: parsedQuery.limit ?? 5,
    })}`;
    const cached = await this.options.cache.get<GeocodeResult[]>(cacheKey);
    if (cached !== undefined) return cached;

    const deadline = this.now() + this.timeoutMs;
    const release = await this.throttle.acquire(deadline);
    if (!release) {
      this.options.fallbackHandler.onFallback('rate_limit_budget');
      return [];
    }

    try {
      const remainingMs = deadline - this.now();
      if (remainingMs <= 0) {
        this.options.fallbackHandler.onFallback('timeout');
        return [];
      }

      const url = this.buildSearchUrl(parsedQuery);
      const controller = new AbortController();
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timeout = this.timer.setTimeout(() => {
          controller.abort();
          reject(new RequestTimeoutError());
        }, remainingMs);
      });

      let response: Response | undefined;
      let payload: unknown;
      try {
        response = await Promise.race([
          this.fetcher(url, {
            method: 'GET',
            headers: {
              Accept: 'application/json',
              'User-Agent': this.options.userAgent,
            },
            signal: controller.signal,
          }),
          timeoutPromise,
        ]);
        if (!response.ok) {
          this.options.fallbackHandler.onFallback('http_error');
          return [];
        }
        payload = await response.json();
      } catch (error) {
        if (error instanceof RequestTimeoutError || controller.signal.aborted) {
          this.options.fallbackHandler.onFallback('timeout');
        } else if (response !== undefined) {
          this.options.fallbackHandler.onFallback('invalid_response', error);
        } else {
          this.options.fallbackHandler.onFallback('network_error', error);
        }
        return [];
      } finally {
        if (timeout !== undefined) this.timer.clearTimeout(timeout);
      }

      const parsedResponse = responseSchema.safeParse(payload);
      if (!parsedResponse.success) {
        this.options.fallbackHandler.onFallback('invalid_response', parsedResponse.error);
        return [];
      }

      const results = parsedResponse.data.map(toResult);
      release();
      if (results.length > 0) {
        await this.options.cache.set(
          cacheKey,
          results,
          GEOCODING_CACHE_TTL_SECONDS,
        );
      }
      return results;
    } finally {
      release();
    }
  }

  private buildSearchUrl(query: z.infer<typeof querySchema>): string {
    const url = new URL('/search', this.options.baseUrl);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('q', query.text);
    url.searchParams.set('limit', String(query.limit ?? 5));
    if (query.countryCode) {
      url.searchParams.set('countrycodes', query.countryCode.toLowerCase());
    }
    return url.toString();
  }
}

class RequestTimeoutError extends Error {}

const systemTimer: TimerPort = {
  setTimeout: (callback, milliseconds) => setTimeout(callback, milliseconds),
  clearTimeout: (timer) => clearTimeout(timer),
};
const processRequestThrottle = new SerialRequestThrottle();

function parseQuery(query: GeocodeQuery): z.infer<typeof querySchema> {
  const parsed = querySchema.safeParse(query);
  if (!parsed.success) {
    throw new ValidationError(
      'Invalid geocoding query',
      parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        issue: issue.message,
      })),
    );
  }
  return parsed.data;
}

function toResult(row: NominatimRow): GeocodeResult {
  return {
    latitude: row.lat,
    longitude: row.lon,
    displayName: row.display_name,
  };
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
