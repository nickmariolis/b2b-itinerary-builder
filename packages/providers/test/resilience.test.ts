import { describe, it, expect } from 'vitest';
import { CircuitBreaker, retry, withTimeout, ProviderError } from '../src/index';

const noSleep = () => Promise.resolve();

describe('withTimeout', () => {
  it('resolves a fast promise', async () => {
    await expect(withTimeout(Promise.resolve(42), 50)).resolves.toBe(42);
  });
  it('rejects with a timeout ProviderError', async () => {
    const never = new Promise<number>(() => {});
    await expect(withTimeout(never, 10)).rejects.toMatchObject({ code: 'timeout' });
  });
});

describe('retry', () => {
  it('returns once the operation succeeds', async () => {
    let calls = 0;
    const r = await retry(async () => {
      calls += 1;
      if (calls < 2) throw new Error('flaky');
      return 'ok';
    }, { sleep: noSleep });
    expect(r).toBe('ok');
    expect(calls).toBe(2);
  });

  it('gives up after exhausting retries', async () => {
    let calls = 0;
    await expect(
      retry(async () => {
        calls += 1;
        throw new Error('down');
      }, { retries: 2, sleep: noSleep }),
    ).rejects.toThrow('down');
    expect(calls).toBe(3); // initial + 2 retries
  });

  it('honors shouldRetry', async () => {
    let calls = 0;
    await expect(
      retry(async () => {
        calls += 1;
        throw new ProviderError('circuit_open');
      }, { sleep: noSleep, shouldRetry: (e) => !(e instanceof ProviderError && e.code === 'circuit_open') }),
    ).rejects.toMatchObject({ code: 'circuit_open' });
    expect(calls).toBe(1);
  });
});

describe('CircuitBreaker', () => {
  it('opens after the failure threshold and rejects fast', async () => {
    let clock = 1000;
    const breaker = new CircuitBreaker({ threshold: 2, resetMs: 100, now: () => clock });
    const boom = () => Promise.reject(new Error('boom'));

    await expect(breaker.run(boom)).rejects.toThrow('boom');
    await expect(breaker.run(boom)).rejects.toThrow('boom');
    expect(breaker.currentState).toBe('open');
    await expect(breaker.run(() => Promise.resolve('x'))).rejects.toMatchObject({ code: 'circuit_open' });
  });

  it('half-opens after resetMs and closes on success', async () => {
    let clock = 1000;
    const breaker = new CircuitBreaker({ threshold: 1, resetMs: 100, now: () => clock });
    await expect(breaker.run(() => Promise.reject(new Error('boom')))).rejects.toThrow();
    expect(breaker.currentState).toBe('open');

    clock += 150; // past reset window
    await expect(breaker.run(() => Promise.resolve('ok'))).resolves.toBe('ok');
    expect(breaker.currentState).toBe('closed');
  });
});
