import { ProviderError } from './types';

/** Reject with a timeout ProviderError if the promise doesn't settle in time. */
export async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ProviderError('timeout', `timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  shouldRetry?: (err: unknown) => boolean;
}

/** Retry an IDEMPOTENT operation with jittered exponential backoff. Never use
 *  for booking (PLAN.md #3.1/#3.4). */
export async function retry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const retries = opts.retries ?? 2;
  const base = opts.baseDelayMs ?? 50;
  const sleep = opts.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const shouldRetry = opts.shouldRetry ?? (() => true);

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt === retries || !shouldRetry(err)) break;
      await sleep(base * 2 ** attempt);
    }
  }
  throw lastErr;
}

type BreakerState = 'closed' | 'open' | 'half-open';

/** Per-provider circuit breaker. Trips open after `threshold` consecutive
 *  failures; after `resetMs` it half-opens to trial one request. */
export class CircuitBreaker {
  private failures = 0;
  private state: BreakerState = 'closed';
  private openedAt = 0;

  constructor(private readonly opts: { threshold?: number; resetMs?: number; now?: () => number } = {}) {}

  private get threshold(): number {
    return this.opts.threshold ?? 3;
  }
  private get resetMs(): number {
    return this.opts.resetMs ?? 10_000;
  }
  private now(): number {
    return (this.opts.now ?? Date.now)();
  }

  get currentState(): BreakerState {
    return this.state;
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'open') {
      if (this.now() - this.openedAt >= this.resetMs) {
        this.state = 'half-open';
      } else {
        throw new ProviderError('circuit_open');
      }
    }
    try {
      const result = await fn();
      this.failures = 0;
      this.state = 'closed';
      return result;
    } catch (err) {
      this.failures += 1;
      if (this.failures >= this.threshold) {
        this.state = 'open';
        this.openedAt = this.now();
      }
      throw err;
    }
  }
}
