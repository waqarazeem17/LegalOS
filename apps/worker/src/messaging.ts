// Messaging providers behind one interface. Real providers (WhatsApp Business
// Cloud API, SMTP, SMS gateway) plug in here in Phase 6 — for now every channel
// falls back to a console log so the reminder pipeline is fully testable.

import type { MessageChannel } from "@legalos/db";

export interface SendResult {
  ok: boolean;
  providerId?: string;
  error?: string;
}

export async function sendMessage(
  channel: MessageChannel,
  recipient: string,
  body: string
): Promise<SendResult> {
  switch (channel) {
    case "WHATSAPP":
      // TODO Phase 6: Meta WhatsApp Business Cloud API (approved templates).
      console.log(`[whatsapp → ${recipient}] ${body}`);
      return { ok: true, providerId: `stub-wa-${Date.now()}` };
    case "SMS":
      // TODO: SMS gateway (Twilio or local PK provider).
      console.log(`[sms → ${recipient}] ${body}`);
      return { ok: true, providerId: `stub-sms-${Date.now()}` };
    case "EMAIL":
      // TODO: SMTP via nodemailer (Resend/SES in production).
      console.log(`[email → ${recipient}] ${body}`);
      return { ok: true, providerId: `stub-email-${Date.now()}` };
  }
}
