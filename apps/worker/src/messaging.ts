// Messaging providers behind one interface.
//
// WhatsApp uses the real Meta WhatsApp Business Cloud API when credentials
// are configured; SMS and email remain console-log stubs pending Phase 6/7
// providers (Twilio/local gateway, SMTP). Every channel is safe to call with
// no credentials at all — it just logs instead of sending, so local dev and
// the reminder pipeline stay fully testable without live accounts.

import type { MessageChannel } from "@legalos/db";

export interface SendResult {
  ok: boolean;
  providerId?: string;
  error?: string;
}

const WHATSAPP_API_VERSION = process.env.WHATSAPP_API_VERSION || "v20.0";

// Meta requires digits only (country code + number, no "+", spaces, or dashes).
function toWhatsAppId(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}

let warnedNoWhatsAppCreds = false;

async function sendWhatsApp(recipient: string, body: string): Promise<SendResult> {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;

  if (!phoneNumberId || !accessToken) {
    if (!warnedNoWhatsAppCreds) {
      console.warn(
        "[whatsapp] WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN not set — falling back to console log."
      );
      warnedNoWhatsAppCreds = true;
    }
    console.log(`[whatsapp → ${recipient}] ${body}`);
    return { ok: true, providerId: `stub-wa-${Date.now()}` };
  }

  // Business-initiated messages outside the 24h customer service window
  // require an approved message template. The template must exist in Meta
  // Business Manager with a single body placeholder ({{1}}) that receives
  // our composed reminder text.
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME || "legalos_notification";
  const templateLang = process.env.WHATSAPP_TEMPLATE_LANG || "en_US";

  try {
    const res = await fetch(
      `https://graph.facebook.com/${WHATSAPP_API_VERSION}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: toWhatsAppId(recipient),
          type: "template",
          template: {
            name: templateName,
            language: { code: templateLang },
            components: [
              { type: "body", parameters: [{ type: "text", text: body }] },
            ],
          },
        }),
      }
    );

    const json = (await res.json()) as {
      messages?: { id: string }[];
      error?: { message?: string; error_user_msg?: string };
    };

    if (!res.ok || json.error) {
      const message = json.error?.error_user_msg || json.error?.message || `HTTP ${res.status}`;
      return { ok: false, error: message };
    }

    return { ok: true, providerId: json.messages?.[0]?.id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown network error" };
  }
}

export async function sendMessage(
  channel: MessageChannel,
  recipient: string,
  body: string
): Promise<SendResult> {
  switch (channel) {
    case "WHATSAPP":
      return sendWhatsApp(recipient, body);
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
