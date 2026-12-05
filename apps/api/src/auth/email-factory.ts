import type { ApiEnv } from '@impactalign/config';
import type { AppLogger } from '../common/logger';
import { BrevoEmailSender } from './brevo-email';
import { ConsoleEmailSender, NoopEmailSender, type EmailSender } from './email';

export function createEmailSender(env: ApiEnv, logger: AppLogger): EmailSender {
  if (env.EMAIL_TRANSPORT === 'console') return new ConsoleEmailSender(logger);
  if (env.EMAIL_TRANSPORT === 'brevo' && env.EMAIL_API_KEY && env.EMAIL_FROM) {
    return new BrevoEmailSender({
      apiKey: env.EMAIL_API_KEY,
      fromEmail: env.EMAIL_FROM,
      fromName: env.EMAIL_FROM_NAME,
      webUrl: env.APP_WEB_URL.replace(/\/$/, ''),
      logger,
    });
  }
  return new NoopEmailSender();
}
