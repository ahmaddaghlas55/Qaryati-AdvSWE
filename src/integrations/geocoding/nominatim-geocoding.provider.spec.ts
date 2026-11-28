import type { Cache } from '../../shared/cache/cache';
import {
  NominatimGeocodingProvider,
  NOMINATIM_TIMEOUT_MS,
  SerialRequestThrottle,
  type GeocodingFallbackHandler,
  type TimerPort,
} from './nominatim-geocoding.provider';

class MemoryCache implements Cache {
  readonly ttls = new Map<string, number>();
  private readonly values = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | undefined> {
    return this.values.get(key) as T | undefined;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.values.set(key, value);
    this.ttls.set(key, ttlSeconds);
  }

  async del(key: string): Promise<void> {
    this.values.delete(key);
  }
}

class FallbackTracker implements GeocodingFallbackHandler {
  readonly reasons: string[] = [];

  onFallback(reason: Parameters<GeocodingFallbackHandler['onFallback']>[0]): void {
    this.reasons.push(reason);
  }
}

class FakeTimer implements TimerPort {
  currentTime = 0;
  readonly delays: number[] = [];
  private readonly tasks: Array<{
    handle: ReturnType<typeof setTimeout>;
    callback: () => void;
    dueAt: number;
  }> = [];

  get hasPending(): boolean {
    return this.tasks.length > 0;
  }

  setTimeout(
    callback: () => void,
    milliseconds: number,
  ): ReturnType<typeof setTimeout> {
    const handle = globalThis.setTimeout(() => undefined, 2147483647);
    this.delays.push(milliseconds);
    this.tasks.push({
      handle,
      callback,
      dueAt: this.currentTime + milliseconds,
    });
    return handle;
  }

  clearTimeout(handle: ReturnType<typeof setTimeout>): void {
    globalThis.clearTimeout(handle);
    const index = this.tasks.findIndex((task) => task.handle === handle);
    if (index >= 0) this.tasks.splice(index, 1);
  }

  advance(milliseconds: number): void {
    this.currentTime += milliseconds;
    const dueTasks = this.tasks.filter((task) => task.dueAt <= this.currentTime);
    for (const task of dueTasks) {
      this.clearTimeout(task.handle);
      task.callback();
    }
  }
}

function makeProvider(
  fetcher: typeof fetch,
  cache = new MemoryCache(),
  fallback = new FallbackTracker(),
  timeoutMs?: number,
  now: () => number = Date.now,
  throttle = new SerialRequestThrottle(now),
  timer?: TimerPort,
) {
  const provider = new NominatimGeocodingProvider({
    baseUrl: 'https://nominatim.openstreetmap.org',
    userAgent: 'qaryati-tests (contact: test@example.invalid)',
    cache,
    fallbackHandler: fallback,
    fetcher,
    ...(timeoutMs !== undefined && { timeoutMs }),
    now,
    throttle,
    timer,
  });
  return { provider, cache, fallback };
}

function resultResponse(rows: unknown[], status = 200): Response {
  return new Response(JSON.stringify(rows), { status });
}

describe('NominatimGeocodingProvider', () => {
  it('sends an identifying User-Agent and caches only successful results for 24 hours', async () => {
    const calls: Array<{ url: string; userAgent: string | null }> = [];
    const fetcher: typeof fetch = async (input, init) => {
      calls.push({
        url: String(input),
        userAgent: new Headers(init?.headers).get('User-Agent'),
      });
      return resultResponse([{
        lat: '31.95',
        lon: '35.20',
        display_name: 'Beita, Palestine',
      }]);
    };
    const { provider, cache } = makeProvider(fetcher);

    const first = await provider.geocode({ text: '  Beita  ', countryCode: 'PS' });
    const cached = await provider.geocode({ text: 'beita', countryCode: 'ps' });

    expect(first).toEqual([{
      latitude: 31.95,
      longitude: 35.2,
      displayName: 'Beita, Palestine',
    }]);
    expect(cached).toEqual(first);
    expect(calls).toHaveSize(1);
    const call = calls[0];
    expect(call).toBeDefined();
    if (!call) throw new Error('Expected one mocked HTTP call');
    expect(call.userAgent).toBe('qaryati-tests (contact: test@example.invalid)');
    expect(new URL(call.url).searchParams.get('countrycodes')).toBe('ps');
    expect([...cache.ttls.values()]).toEqual([86400]);
  });

  it('does not cache no-results or unsuccessful HTTP responses and does not retry', async () => {
    let fetchCount = 0;
    const fetcher: typeof fetch = async () => {
      fetchCount += 1;
      return resultResponse([], fetchCount === 1 ? 200 : 429);
    };
    const { provider, cache, fallback } = makeProvider(fetcher);

    expect(await provider.geocode({ text: 'no matching place' })).toEqual([]);
    expect(await provider.geocode({ text: 'rate limited' })).toEqual([]);

    expect(fetchCount).toBe(2);
    expect(cache.ttls.size).toBe(0);
    expect(fallback.reasons).toEqual(['http_error']);
  });

  it('falls back after the four-second timeout and aborts the request', async () => {
    let signal: AbortSignal | undefined;
    const timer = new FakeTimer();
    const now = () => timer.currentTime;
    const throttle = new SerialRequestThrottle(now, async (milliseconds) => {
      timer.advance(milliseconds);
    }, timer);
    const fetcher: typeof fetch = (_input, init) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>(() => undefined);
    };
    const { provider, fallback } = makeProvider(
      fetcher,
      new MemoryCache(),
      new FallbackTracker(),
      undefined,
      now,
      throttle,
      timer,
    );

    const pending = provider.geocode({ text: 'Beita' });
    for (let attempt = 0; attempt < 5 && !timer.hasPending; attempt += 1) {
      await Promise.resolve();
    }
    expect(timer.delays).toEqual([NOMINATIM_TIMEOUT_MS]);
    timer.advance(NOMINATIM_TIMEOUT_MS);
    expect(await pending).toEqual([]);
    expect(signal?.aborted).toBeTrue();
    expect(fallback.reasons).toEqual(['timeout']);
  });

  it('returns no coordinates when the throttle wait would exceed the request budget', async () => {
    const timer = new FakeTimer();
    const now = () => timer.currentTime;
    const throttle = new SerialRequestThrottle(
      now,
      async (milliseconds) => { timer.advance(milliseconds); },
      timer,
    );
    const firstLease = await throttle.acquire(5000);
    expect(firstLease).not.toBeNull();
    let fetchCount = 0;
    const fetcher: typeof fetch = async () => {
      fetchCount += 1;
      return resultResponse([]);
    };
    const fallback = new FallbackTracker();
    const { provider } = makeProvider(
      fetcher,
      new MemoryCache(),
      fallback,
      1000,
      now,
      throttle,
      timer,
    );

    const pending = provider.geocode({ text: 'another place' });
    for (let attempt = 0; attempt < 5 && !timer.hasPending; attempt += 1) {
      await Promise.resolve();
    }
    timer.advance(1000);
    expect(await pending).toEqual([]);
    firstLease?.();

    expect(fetchCount).toBe(0);
    expect(fallback.reasons).toEqual(['rate_limit_budget']);
  });

  it('keeps concurrent outbound calls serialized and one second apart', async () => {
    const timer = new FakeTimer();
    const now = () => timer.currentTime;
    const throttle = new SerialRequestThrottle(
      now,
      async (milliseconds) => { timer.advance(milliseconds); },
      timer,
    );
    const starts: number[] = [];

    const firstLease = await throttle.acquire(5000);
    starts.push(now());
    let secondReady = false;
    const secondPromise = throttle.acquire(5000).then((lease) => {
      secondReady = true;
      return lease;
    });
    for (let attempt = 0; attempt < 5; attempt += 1) await Promise.resolve();
    expect(secondReady).toBeFalse();

    firstLease?.();
    const secondLease = await secondPromise;
    starts.push(now());
    secondLease?.();
    const thirdLease = await throttle.acquire(5000);
    starts.push(now());
    thirdLease?.();

    expect(starts).toEqual([0, 1000, 2000]);
  });

  it('returns an empty result for malformed provider data without caching it', async () => {
    const fetcher: typeof fetch = async () => resultResponse([{ lat: 'bad' }]);
    const { provider, cache, fallback } = makeProvider(fetcher);

    expect(await provider.geocode({ text: 'Beita' })).toEqual([]);
    expect(cache.ttls.size).toBe(0);
    expect(fallback.reasons).toEqual(['invalid_response']);
  });
});
