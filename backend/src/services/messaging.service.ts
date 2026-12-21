import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { getIntegrationConfig } from '../modules/admin/settings.service.js';

function normalizeSmsRecipient(mobile: string): string {
  const digits = mobile.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export async function sendSmsOtp(mobile: string, otp: string): Promise<boolean> {
  if (env.NODE_ENV === 'test') return false;
  const recipient = normalizeSmsRecipient(mobile);

  if (env.TWOFACTOR_API_KEY) {
    try {
      const templateSuffix = env.TWO_FACTOR_TEMPLATE_NAME
        ? `/${encodeURIComponent(env.TWO_FACTOR_TEMPLATE_NAME)}`
        : '';
      const url = `https://2factor.in/API/V1/${env.TWOFACTOR_API_KEY}/SMS/${recipient}/${encodeURIComponent(otp)}${templateSuffix}`;
      const res = (await fetch(url, { method: 'GET' })) as unknown as {
        ok: boolean;
        status: number;
        text: () => Promise<string>;
      };
      if (res.ok) {
        logger.info({ mobile }, '2Factor SMS OTP sent');
        return true;
      }
      const errText = await res.text();
      logger.warn({ status: res.status, errText, mobile }, '2Factor SMS dispatch failed');
    } catch (err) {
      logger.warn({ err, mobile }, '2Factor SMS dispatch error');
    }
  }

  const cfg = await getIntegrationConfig();
  if (!cfg.brevoApiKey) return false;

  try {
    const res = (await fetch('https://api.brevo.com/v3/transactionalSMS/sms', {
      method: 'POST',
      headers: {
        'api-key': cfg.brevoApiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: cfg.brevoSmsSender.slice(0, 11),
        recipient,
        content: `Your TankerSeva verification OTP is ${otp}. Valid for ${Math.round(env.OTP_EXPIRY_SECONDS / 60)} minutes. Do not share with anyone.`,
        type: 'transactional',
      }),
    })) as unknown as { ok: boolean; status: number; text: () => Promise<string> };

    if (!res.ok) {
      const errText = await res.text();
      logger.warn({ status: res.status, errText, mobile }, 'Brevo SMS dispatch failed');
      return false;
    }

    logger.info({ mobile }, 'Brevo SMS OTP sent');
    return true;
  } catch (err) {
    logger.warn({ err, mobile }, 'Brevo SMS dispatch error');
    return false;
  }
}

export async function sendSecurityEmail(params: {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
}): Promise<boolean> {
  if (env.NODE_ENV === 'test') return false;
  const cfg = await getIntegrationConfig();
  if (!cfg.brevoApiKey || !cfg.brevoSenderEmail) return false;

  try {
    const res = (await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': cfg.brevoApiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          name: cfg.brevoSenderName,
          email: cfg.brevoSenderEmail,
        },
        to: [
          {
            email: params.toEmail,
            name: params.toName || params.toEmail,
          },
        ],
        subject: params.subject,
        htmlContent: params.htmlContent,
      }),
    })) as unknown as { ok: boolean; status: number; text: () => Promise<string> };

    if (!res.ok) {
      const errText = await res.text();
      logger.warn({ status: res.status, errText, toEmail: params.toEmail }, 'Brevo email dispatch failed');
      return false;
    }

    logger.info({ toEmail: params.toEmail, subject: params.subject }, 'Brevo security email sent');
    return true;
  } catch (err) {
    logger.warn({ err, toEmail: params.toEmail }, 'Brevo email dispatch error');
    return false;
  }
}
