import nodemailer from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: Number(env.SMTP_PORT),
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
  },
});

const send = async (to: string, subject: string, html: string): Promise<void> => {
  try {
    await transporter.sendMail({ from: env.EMAIL_FROM, to, subject, html });
    logger.info(`Email sent to ${to}: ${subject}`);
  } catch (error) {
    // Email failure is non-fatal — log and continue
    logger.error(`Failed to send email to ${to}`, error);
  }
};

export const emailService = {
  async sendVerificationEmail(to: string, token: string): Promise<void> {
    const url = `${env.FRONTEND_URL}/verify-email?token=${token}`;
    await send(to, 'Verify your email', `<p>Click <a href="${url}">here</a> to verify your email.</p>`);
  },

  async sendPasswordResetEmail(to: string, token: string): Promise<void> {
    const url = `${env.FRONTEND_URL}/reset-password?token=${token}`;
    await send(
      to,
      'Reset your password',
      `<p>Click <a href="${url}">here</a> to reset your password. Link expires in 10 minutes.</p>`
    );
  },

  async sendWelcomeEmail(to: string, firstName: string): Promise<void> {
    await send(to, `Welcome to ${env.APP_NAME}`, `<p>Hi ${firstName}, welcome to ${env.APP_NAME}!</p>`);
  },

  // Sent when someone tries to register with an email that already has an account.
  // Lets the register endpoint return an identical response for new vs. existing
  // emails (no account enumeration) while still informing the real owner.
  async sendAccountExistsEmail(to: string): Promise<void> {
    const loginUrl = `${env.FRONTEND_URL}/login`;
    const resetUrl = `${env.FRONTEND_URL}/forgot-password`;
    await send(
      to,
      `You already have a ${env.APP_NAME} account`,
      `<p>Someone tried to register with this email, but an account already exists.</p>
       <p>If this was you, <a href="${loginUrl}">log in here</a>. ` +
        `Forgot your password? <a href="${resetUrl}">Reset it here</a>.</p>
       <p>If this wasn't you, you can safely ignore this email.</p>`
    );
  },
};
