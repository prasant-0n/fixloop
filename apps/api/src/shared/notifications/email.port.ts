import nodemailer, { type Transporter } from 'nodemailer';
import type { Logger } from '@fixloop/logger';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailPort {
  send(message: EmailMessage): Promise<void>;
}

export class SmtpEmailAdapter implements EmailPort {
  private readonly transporter: Transporter;

  constructor(
    private readonly config: { host: string; port: number; from: string },
    private readonly logger: Logger,
  ) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: false,
    });
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: this.config.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    this.logger.info({ subject: message.subject }, 'Dispatched email via SMTP adapter');
  }
}

export class ConsoleEmailAdapter implements EmailPort {
  constructor(private readonly logger: Logger) {}

  async send(message: EmailMessage): Promise<void> {
    this.logger.info({ subject: message.subject }, 'Email logged via console adapter');
  }
}

export class InMemoryEmailAdapter implements EmailPort {
  public readonly sent: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<void> {
    this.sent.push(message);
  }
}
