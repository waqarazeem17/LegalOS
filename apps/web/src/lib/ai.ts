import { prisma, type AiProvider } from "@legalos/db";
import { decryptSecret } from "@/lib/crypto";

// Provider-agnostic AI client. Groq and Ollama both speak the
// OpenAI-compatible /v1/chat/completions format, so one implementation
// covers both — only the base URL, auth header, and model differ.
//
// Protections:
// - per-user daily soft cap (one heavy user can't drain the firm's quota)
// - one automatic retry with backoff when the provider rate-limits (429)
// - automatic fallback to a configured Ollama server when Groq stays limited

export type AiEndpoint = {
  provider: "GROQ" | "OLLAMA";
  baseUrl: string;
  apiKey: string | null;
  model: string;
};

export const AI_DEFAULTS = {
  GROQ: {
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
  },
  OLLAMA: {
    baseUrl: "http://localhost:11434",
    model: "llama3.1:8b",
  },
} as const;

// Generations per user per day (viewing cached briefs is always free).
export const AI_DAILY_USER_CAP = Number(process.env.AI_DAILY_USER_CAP || 10);

export class AiFriendlyError extends Error {}

export class AiNotConfiguredError extends AiFriendlyError {
  constructor() {
    super("AI is not configured. Ask your administrator to set it up in Settings.");
  }
}

type FirmAi = {
  aiProvider: AiProvider;
  aiApiKey: string | null;
  aiModel: string | null;
  aiBaseUrl: string | null;
};

function primaryEndpoint(firm: FirmAi): AiEndpoint {
  if (firm.aiProvider === "GROQ") {
    return {
      provider: "GROQ",
      baseUrl: AI_DEFAULTS.GROQ.baseUrl,
      apiKey: firm.aiApiKey ? decryptSecret(firm.aiApiKey) : null,
      model: firm.aiModel || AI_DEFAULTS.GROQ.model,
    };
  }
  return {
    provider: "OLLAMA",
    baseUrl: firm.aiBaseUrl?.replace(/\/+$/, "") || AI_DEFAULTS.OLLAMA.baseUrl,
    apiKey: null,
    model: firm.aiModel || AI_DEFAULTS.OLLAMA.model,
  };
}

// When Groq is the primary and an Ollama URL is also configured, that URL
// acts as the overflow fallback for rate-limited moments.
function fallbackEndpoint(firm: FirmAi): AiEndpoint | null {
  if (firm.aiProvider !== "GROQ" || !firm.aiBaseUrl?.trim()) return null;
  return {
    provider: "OLLAMA",
    baseUrl: firm.aiBaseUrl.replace(/\/+$/, ""),
    apiKey: null,
    model: AI_DEFAULTS.OLLAMA.model,
  };
}

async function loadFirmAi(): Promise<FirmAi> {
  const firm = await prisma.firmSettings.findUnique({ where: { id: 1 } });
  if (!firm || firm.aiProvider === "NONE") throw new AiNotConfiguredError();
  if (firm.aiProvider === "GROQ" && !firm.aiApiKey) throw new AiNotConfiguredError();
  return firm;
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatResult = {
  content: string;
  promptTokens: number;
  completionTokens: number;
  durationMs: number;
  model: string;
  provider: string;
};

class RateLimitedError extends Error {
  constructor() {
    super("rate limited");
  }
}

async function callEndpoint(
  endpoint: AiEndpoint,
  messages: ChatMessage[],
  maxTokens: number
): Promise<Omit<ChatResult, "durationMs">> {
  const url =
    endpoint.provider === "OLLAMA"
      ? `${endpoint.baseUrl}/v1/chat/completions`
      : `${endpoint.baseUrl}/chat/completions`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(endpoint.apiKey ? { Authorization: `Bearer ${endpoint.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: endpoint.model,
      messages,
      temperature: 0.3,
      max_tokens: maxTokens,
    }),
  });

  if (res.status === 429) throw new RateLimitedError();

  const json = (await res.json().catch(() => ({}))) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    error?: { message?: string } | string;
  };

  if (!res.ok) {
    const detail =
      typeof json.error === "string" ? json.error : json.error?.message || `HTTP ${res.status}`;
    throw new Error(detail);
  }

  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("The model returned an empty response.");

  return {
    content,
    promptTokens: json.usage?.prompt_tokens ?? 0,
    completionTokens: json.usage?.completion_tokens ?? 0,
    model: endpoint.model,
    provider: endpoint.provider,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One chat completion with cap, retry, and fallback. Logs usage per user. */
export async function aiChat(
  messages: ChatMessage[],
  opts: { userId: string; feature: string; caseId?: string; maxTokens?: number }
): Promise<ChatResult> {
  const firm = await loadFirmAi();

  // ── soft daily cap per user ──
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const usedToday = await prisma.aiUsage.count({
    where: { userId: opts.userId, ok: true, createdAt: { gte: dayStart } },
  });
  if (usedToday >= AI_DAILY_USER_CAP) {
    throw new AiFriendlyError(
      `You've reached today's limit of ${AI_DAILY_USER_CAP} AI generations. ` +
        "Existing briefs stay available — the limit resets at midnight."
    );
  }

  const primary = primaryEndpoint(firm);
  const fallback = fallbackEndpoint(firm);
  const started = Date.now();

  const record = async (
    endpoint: AiEndpoint,
    outcome: { ok: true; result: Omit<ChatResult, "durationMs"> } | { ok: false; error: string }
  ) => {
    await prisma.aiUsage
      .create({
        data: {
          userId: opts.userId,
          feature: opts.feature,
          provider: endpoint.provider,
          model: endpoint.model,
          promptTokens: outcome.ok ? outcome.result.promptTokens : 0,
          completionTokens: outcome.ok ? outcome.result.completionTokens : 0,
          durationMs: Date.now() - started,
          caseId: opts.caseId ?? null,
          ok: outcome.ok,
          error: outcome.ok ? null : outcome.error.slice(0, 500),
        },
      })
      .catch(() => {});
  };

  const maxTokens = opts.maxTokens ?? 1500;

  try {
    // attempt 1
    try {
      const result = await callEndpoint(primary, messages, maxTokens);
      await record(primary, { ok: true, result });
      return { ...result, durationMs: Date.now() - started };
    } catch (err) {
      if (!(err instanceof RateLimitedError)) throw err;
    }

    // attempt 2 — brief backoff, same provider (per-minute limits often clear)
    await sleep(2500);
    try {
      const result = await callEndpoint(primary, messages, maxTokens);
      await record(primary, { ok: true, result });
      return { ...result, durationMs: Date.now() - started };
    } catch (err) {
      if (!(err instanceof RateLimitedError)) throw err;
    }

    // attempt 3 — fallback Ollama when configured
    if (fallback) {
      const result = await callEndpoint(fallback, messages, maxTokens);
      await record(fallback, { ok: true, result });
      return { ...result, durationMs: Date.now() - started };
    }

    throw new AiFriendlyError(
      "The AI service is busy right now (free-tier rate limit). Please try again in a minute or two."
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown AI error";
    await record(primary, { ok: false, error: message });
    if (err instanceof AiFriendlyError) throw err;
    throw new AiFriendlyError(`AI request failed: ${message}`);
  }
}

/** Lightweight connectivity check used by the Settings "test" button. */
export async function aiPing(): Promise<{ ok: boolean; detail: string }> {
  try {
    const firm = await loadFirmAi();
    const endpoint = primaryEndpoint(firm);
    const result = await callEndpoint(
      endpoint,
      [{ role: "user", content: "Reply with the single word: ok" }],
      5
    );
    return { ok: true, detail: `Connected — ${result.provider} · ${result.model}` };
  } catch (err) {
    if (err instanceof RateLimitedError) {
      return { ok: true, detail: "Key accepted, but the provider is rate-limited right now." };
    }
    return { ok: false, detail: err instanceof Error ? err.message : "Connection failed" };
  }
}
