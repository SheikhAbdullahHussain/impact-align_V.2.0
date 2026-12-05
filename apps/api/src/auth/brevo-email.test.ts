import { describe, expect, it, vi } from 'vitest';
import { parseApiEnv } from '@impactalign/config';
import type { AppLogger } from '../common/logger';
import { BrevoEmailSender } from './brevo-email';

const KEY = 'test-key-1234567890';
const logger = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });
const sender = (log: ReturnType<typeof logger>, fetchImpl: typeof fetch) =>
  new BrevoEmailSender({
    apiKey: KEY,
    fromEmail: 'info@example.org',
    fromName: 'ImpactAlign',
    webUrl: 'https://web.example.org',
    logger: log as unknown as AppLogger,
    fetchImpl,
  });

describe('BrevoEmailSender', () => {
  it('posts the verification email with the key in a header', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    await sender(logger(), fetchImpl as unknown as typeof fetch).sendVerification({
      to: 'maria@example.org',
      link: 'https://web.example.org/verify-email?token=abc',
    });

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as Record<string, string>)['api-key']).toBe(KEY);
    const body = JSON.parse(String(init.body));
    expect(body.to).toEqual([{ email: 'maria@example.org' }]);
    expect(body.sender.email).toBe('info@example.org');
    expect(body.textContent).toContain('https://web.example.org/verify-email?token=abc');
    expect(body.htmlContent).toContain('href="https://web.example.org/verify-email?token=abc"');
  });

  it('escapes the link in the HTML part', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    await sender(logger(), fetchImpl as unknown as typeof fetch).sendPasswordReset({
      to: 'maria@example.org',
      link: 'https://x.example.org/"><script>alert(1)</script>',
    });
    const body = JSON.parse(String((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body));
    expect(body.htmlContent).not.toContain('<script>');
  });

  it('does not throw when the provider refuses, and never logs the key or the link', async () => {
    const log = logger();
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 401 });
    await expect(
      sender(log, fetchImpl as unknown as typeof fetch).sendVerification({
        to: 'maria@example.org',
        link: 'https://web.example.org/verify-email?token=secret-token',
      }),
    ).resolves.toBeUndefined();
    const logged = JSON.stringify(log.error.mock.calls);
    expect(logged).toContain('401');
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain('secret-token');
  });

  it('does not throw when the network fails', async () => {
    const log = logger();
    const fetchImpl = vi.fn().mockRejectedValue(new Error('network down'));
    await expect(
      sender(log, fetchImpl as unknown as typeof fetch).sendAccountExists({
        to: 'maria@example.org',
      }),
    ).resolves.toBeUndefined();
    expect(log.error).toHaveBeenCalled();
  });
});

describe('email environment', () => {
  const base = {
    NODE_ENV: 'test',
    API_CORS_ORIGINS: 'http://localhost:3000',
    MONGODB_URI: 'mongodb://localhost:27017/test',
    REDIS_URL: 'redis://localhost:6379',
  };

  it('needs a key and a sender address for brevo', () => {
    expect(() => parseApiEnv({ ...base, EMAIL_TRANSPORT: 'brevo' })).toThrow();
    expect(() =>
      parseApiEnv({
        ...base,
        EMAIL_TRANSPORT: 'brevo',
        EMAIL_API_KEY: KEY,
        EMAIL_FROM: 'info@example.org',
      }),
    ).not.toThrow();
  });
});
