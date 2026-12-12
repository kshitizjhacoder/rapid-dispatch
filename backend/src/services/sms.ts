import { maskPhone } from '../domain/phone';

/**
 * Where SMS messages go. The app only depends on this interface, so a real provider
 * (Twilio, MSG91, SNS...) can replace ConsoleSmsSender without touching the auth logic.
 */
export interface SmsSender {
  send(phone: string, text: string): Promise<void>;
}

/** Stand-in for a real SMS provider: writes the message to the server log. */
export class ConsoleSmsSender implements SmsSender {
  async send(phone: string, text: string): Promise<void> {
    console.log(`[SMS → ${maskPhone(phone)}] ${text}`);
  }
}
