import type { Logger } from '@fixloop/logger';

export interface SmsOtpMessage {
  phone: string;
  code: string;
}

export interface SmsPort {
  sendOtp(message: SmsOtpMessage): Promise<void>;
}

export class DevLoggerSmsAdapter implements SmsPort {
  constructor(
    private readonly logger: Logger,
    private readonly nodeEnv: string,
  ) {}

  async sendOtp(message: SmsOtpMessage): Promise<void> {
    if (this.nodeEnv === 'development') {
      this.logger.info(
        { channel: 'sms_dev', otpPreview: message.code },
        'Dispatched verification OTP via dev SMS adapter',
      );
      return;
    }
    this.logger.info({ channel: 'sms' }, 'Dispatched verification OTP via SMS adapter');
  }
}

export class InMemorySmsAdapter implements SmsPort {
  public readonly sent: SmsOtpMessage[] = [];

  async sendOtp(message: SmsOtpMessage): Promise<void> {
    this.sent.push(message);
  }
}
