import type { AppLogger } from '../common/logger';
import type { EmailSender } from './email';

/** Brevo transactional email API. Confirm the URL against Brevo's current API docs. */
const ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 5_000;

export interface BrevoOptions {
  readonly apiKey: string;
  readonly fromEmail: string;
  readonly fromName: string;
  readonly webUrl: string;
  readonly logger: AppLogger;
  readonly fetchImpl?: typeof fetch;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

interface Action {
  readonly label: string;
  readonly href: string;
}

/**
 * Sends the account emails through Brevo over HTTPS. A failed send is logged (status only, never the
 * key or the secret link) and never breaks the request that asked for it.
 */
export class BrevoEmailSender implements EmailSender {
  constructor(private readonly options: BrevoOptions) {}

  sendVerification({ to, link }: { to: string; link: string }): Promise<void> {
    return this.send(
      'verify-email',
      to,
      'Verify your email for ImpactAlign',
      [
        'Welcome to ImpactAlign.',
        'Confirm your email address to finish setting up your account. This link works for 24 hours.',
      ],
      { label: 'Verify email', href: link },
      'If you did not create this account, you can ignore this email.',
    );
  }

  sendPasswordReset({ to, link }: { to: string; link: string }): Promise<void> {
    return this.send(
      'reset-password',
      to,
      'Reset your ImpactAlign password',
      ['We received a request to reset your password. This link works for 1 hour.'],
      { label: 'Reset password', href: link },
      'If you did not ask for this, you can ignore this email. Your password stays the same.',
    );
  }

  sendAccountExists({ to }: { to: string }): Promise<void> {
    return this.send(
      'account-exists',
      to,
      'ImpactAlign account notice',
      [
        'Someone tried to create an ImpactAlign account with this email address, but an account already exists.',
      ],
      { label: 'Sign in', href: `${this.options.webUrl}/login` },
      'If this was not you, you can ignore this email.',
    );
  }

  private async send(
    kind: string,
    to: string,
    subject: string,
    lines: readonly string[],
    action: Action,
    footer: string,
  ): Promise<void> {
    const { apiKey, fromEmail, fromName, logger } = this.options;
    const doFetch = this.options.fetchImpl ?? fetch;

    const text = [...lines, `${action.label}: ${action.href}`, footer].join('\n\n');
    const html = [
      ...lines.map((line) => `<p>${escapeHtml(line)}</p>`),
      `<p><a href="${escapeHtml(action.href)}">${escapeHtml(action.label)}</a></p>`,
      `<p>${escapeHtml(footer)}</p>`,
    ].join('');

    try {
      const response = await doFetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { email: fromEmail, name: fromName },
          to: [{ email: to }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        logger.error({ kind, status: response.status }, 'Email provider refused the message');
      }
    } catch {
      logger.error({ kind }, 'Email could not be sent');
    }
  }
}
