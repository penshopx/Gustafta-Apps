/**
 * Isolated, non-streaming Meta Muse adapter used only by the evaluation script.
 * It is deliberately not part of the customer model router or any HTTP route.
 */

export const META_MUSE_BASE_URL = "https://api.meta.ai/v1";
export const META_MUSE_MODEL = "muse-spark-1.3";
export const META_MUSE_CHAT_COMPLETIONS_URL =
  `${META_MUSE_BASE_URL}/chat/completions`;

export const META_MUSE_STANDARD_PRICING = {
  inputUsdPerMillion: 1.25,
  cachedInputUsdPerMillion: 0.15,
  outputUsdPerMillion: 4.25,
  source: "https://dev.meta.ai/docs/pricing-rate-limits",
  checkedOn: "2026-12-06",
} as const;

export interface PilotMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface PilotUsage {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
}

export interface MetaMusePilotCompletion {
  text: string;
  usage: PilotUsage | null;
  elapsedMs: number;
}

export interface MuseBenchmarkCase {
  id: string;
  question: string;
  sourceContext: string;
  expectedFacts: string[];
  sourceRef: string;
  reviewedBy: string | null;
}

export function validateMuseBenchmarkCases(
  cases: MuseBenchmarkCase[],
): string[] {
  const errors: string[] = [];
  if (cases.length !== 20) {
    errors.push(`Expected exactly 20 cases, received ${cases.length}.`);
  }

  const seen = new Set<string>();
  for (const item of cases) {
    if (!item.id.trim()) errors.push("A benchmark case is missing its id.");
    if (seen.has(item.id)) errors.push(`Duplicate benchmark id: ${item.id}`);
    seen.add(item.id);
    if (!item.question.trim()) errors.push(`${item.id} is missing a question.`);
    if (!item.sourceContext.trim()) errors.push(`${item.id} is missing source context.`);
    if (!item.sourceRef.trim()) errors.push(`${item.id} is missing a source reference.`);
    if (!Array.isArray(item.expectedFacts) || item.expectedFacts.length === 0) {
      errors.push(`${item.id} is missing expected facts.`);
    }
  }

  return errors;
}

export function unreviewedMuseBenchmarkCaseIds(
  cases: MuseBenchmarkCase[],
): string[] {
  return cases
    .filter((item) => !item.reviewedBy?.trim())
    .map((item) => item.id);
}

function finiteNonNegative(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

export function normalizeMuseUsage(raw: any): PilotUsage | null {
  const inputTokens = finiteNonNegative(raw?.prompt_tokens);
  const outputTokens = finiteNonNegative(raw?.completion_tokens);
  if (inputTokens === null || outputTokens === null) return null;

  const cachedInputTokens = Math.min(
    inputTokens,
    finiteNonNegative(raw?.prompt_tokens_details?.cached_tokens) ?? 0,
  );

  return { inputTokens, outputTokens, cachedInputTokens };
}

export function calculateMuseSparkStandardCostUsd(
  usage: PilotUsage,
): number {
  const inputTokens = Math.max(0, Math.floor(usage.inputTokens));
  const outputTokens = Math.max(0, Math.floor(usage.outputTokens));
  const cachedInputTokens = Math.min(
    inputTokens,
    Math.max(0, Math.floor(usage.cachedInputTokens)),
  );
  const uncachedInputTokens = inputTokens - cachedInputTokens;

  const cost =
    (uncachedInputTokens * META_MUSE_STANDARD_PRICING.inputUsdPerMillion +
      cachedInputTokens * META_MUSE_STANDARD_PRICING.cachedInputUsdPerMillion +
      outputTokens * META_MUSE_STANDARD_PRICING.outputUsdPerMillion) /
    1_000_000;

  return Number(cost.toFixed(10));
}

export function calculateBaselineCostUsd(
  usage: { inputTokens: number; outputTokens: number; cachedInputTokens?: number } | null | undefined,
  prices?: {
    inputUsdPerMillion: number;
    outputUsdPerMillion: number;
    cachedInputUsdPerMillion?: number;
  },
): number | null {
  if (!usage || !prices) return null;
  const inputTokens = Math.max(0, Math.floor(usage.inputTokens));
  const outputTokens = Math.max(0, Math.floor(usage.outputTokens));
  const cachedInputTokens = Math.min(
    inputTokens,
    Math.max(0, Math.floor(usage.cachedInputTokens ?? 0)),
  );
  const uncachedInputTokens = inputTokens - cachedInputTokens;
  const cachedRate = prices.cachedInputUsdPerMillion ?? prices.inputUsdPerMillion;
  const values = [
    prices.inputUsdPerMillion,
    prices.outputUsdPerMillion,
    cachedRate,
  ];
  if (values.some((value) => !Number.isFinite(value) || value < 0)) return null;

  return Number(
    (
      (uncachedInputTokens * prices.inputUsdPerMillion +
        cachedInputTokens * cachedRate +
        outputTokens * prices.outputUsdPerMillion) /
      1_000_000
    ).toFixed(10),
  );
}

export class MetaMusePilotError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "MetaMusePilotError";
    this.status = status;
  }
}

export async function createMetaMusePilotCompletion(options: {
  apiKey: string;
  messages: PilotMessage[];
  maxTokens?: number;
  fetchImpl?: typeof fetch;
}): Promise<MetaMusePilotCompletion> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) throw new MetaMusePilotError("Meta Model API key is not configured.");
  if (options.messages.length === 0) {
    throw new MetaMusePilotError("At least one message is required.");
  }

  const maxTokens = options.maxTokens ?? 600;
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 1200) {
    throw new MetaMusePilotError("Pilot output limit must be between 1 and 1200 tokens.");
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const startedAt = performance.now();
  let response: Response;
  try {
    response = await fetchImpl(META_MUSE_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: META_MUSE_MODEL,
        messages: options.messages,
        temperature: 0,
        max_completion_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new MetaMusePilotError("Meta Model API request failed before a response was received.");
  }

  if (!response.ok) {
    // Do not include the response body: providers can echo sensitive request data.
    throw new MetaMusePilotError(
      `Meta Model API returned HTTP ${response.status}.`,
      response.status,
    );
  }

  let payload: any;
  try {
    payload = await response.json();
  } catch {
    throw new MetaMusePilotError("Meta Model API returned invalid JSON.");
  }

  const text = payload?.choices?.[0]?.message?.content;
  if (typeof text !== "string") {
    throw new MetaMusePilotError("Meta Model API response did not contain a text answer.");
  }

  return {
    text,
    usage: normalizeMuseUsage(payload?.usage),
    elapsedMs: Math.max(0, performance.now() - startedAt),
  };
}
