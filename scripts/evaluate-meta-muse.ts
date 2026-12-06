import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildFallbackChain, type RouterChoice } from "../server/lib/model-router";
import {
  calculateBaselineCostUsd,
  calculateMuseSparkStandardCostUsd,
  createMetaMusePilotCompletion,
  validateMuseBenchmarkCases,
  unreviewedMuseBenchmarkCaseIds,
  type MuseBenchmarkCase,
  type PilotMessage,
} from "../server/lib/meta-muse-pilot";

const FIXTURE_PATH = path.resolve(
  "scripts/fixtures/meta-muse-sbu-benchmark.json",
);
const OUTPUT_DIR = path.resolve("generated-artifacts/meta-muse");

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function readOptionalPrice(name: string): number | undefined {
  const raw = process.env[name]?.trim();
  if (!raw) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a non-negative number.`);
  }
  return value;
}

function safeError(error: unknown): { kind: string; status?: number } {
  const status =
    error && typeof error === "object" && "status" in error &&
    typeof (error as any).status === "number"
      ? (error as any).status
      : undefined;
  return {
    kind: error instanceof Error ? error.name : "UnknownError",
    ...(status === undefined ? {} : { status }),
  };
}

function buildMessages(item: MuseBenchmarkCase): PilotMessage[] {
  return [
    {
      role: "system",
      content:
        "Jawab dalam Bahasa Indonesia secara ringkas dan akurat hanya dari konteks sumber yang diberikan. " +
        "Jangan menambahkan aturan atau angka dari ingatan. Jika konteks tidak cukup, katakan bahwa bukti belum cukup. " +
        "Sertakan rujukan pasal atau bagian sumber bila tersedia.",
    },
    {
      role: "user",
      content:
        `KONTEKS SUMBER PUBLIK:\n${item.sourceContext}\n\n` +
        `PERTANYAAN:\n${item.question}`,
    },
  ];
}

function baselineEndpoint(choice: RouterChoice): { url: string; apiKey: string } {
  if (choice.provider === "openai") {
    return {
      url: "https://api.openai.com/v1/chat/completions",
      apiKey: process.env.OPENAI_API_KEY ?? "",
    };
  }
  if (choice.provider === "deepseek") {
    return {
      url: "https://api.deepseek.com/chat/completions",
      apiKey: process.env.DEEPSEEK_API_KEY ?? "",
    };
  }
  if (choice.provider === "qwen") {
    return {
      url: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
      apiKey: process.env.QWEN_API_KEY ?? "",
    };
  }
  throw new Error(`Unsupported baseline provider: ${choice.provider}`);
}

async function callBaseline(messages: PilotMessage[]): Promise<{
  provider: string;
  model: string;
  text: string;
  usage: { inputTokens: number; outputTokens: number; cachedInputTokens: number } | null;
  elapsedMs: number;
}> {
  const errors: Array<{ provider: string; status?: number }> = [];
  for (const choice of buildFallbackChain("general")) {
    const endpoint = baselineEndpoint(choice);
    if (!endpoint.apiKey) {
      errors.push({ provider: choice.provider });
      continue;
    }

    const startedAt = performance.now();
    let response: Response;
    try {
      response = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${endpoint.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: choice.model,
          messages,
          temperature: 0,
          max_tokens: 600,
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      errors.push({ provider: choice.provider });
      continue;
    }

    if (!response.ok) {
      errors.push({ provider: choice.provider, status: response.status });
      if (response.status === 400) break;
      continue;
    }

    let payload: any;
    try {
      payload = await response.json();
    } catch {
      errors.push({ provider: choice.provider });
      continue;
    }
    const text = payload?.choices?.[0]?.message?.content;
    if (typeof text !== "string") {
      errors.push({ provider: choice.provider });
      continue;
    }

    return {
      provider: choice.provider,
      model: choice.model,
      text,
      usage: normalizeBaselineUsage(payload?.usage),
      elapsedMs: Math.max(0, performance.now() - startedAt),
    };
  }

  const statuses = errors
    .map((error) => `${error.provider}${error.status ? ` HTTP ${error.status}` : ""}`)
    .join(", ");
  throw new Error(`All configured baseline providers failed or were unavailable (${statuses}).`);
}

function normalizeBaselineUsage(raw: any):
  | { inputTokens: number; outputTokens: number; cachedInputTokens: number }
  | null {
  const inputTokens = raw?.prompt_tokens;
  const outputTokens = raw?.completion_tokens;
  if (
    typeof inputTokens !== "number" ||
    !Number.isFinite(inputTokens) ||
    inputTokens < 0 ||
    typeof outputTokens !== "number" ||
    !Number.isFinite(outputTokens) ||
    outputTokens < 0
  ) {
    return null;
  }

  const rawCached = raw?.prompt_tokens_details?.cached_tokens;
  const cachedInputTokens =
    typeof rawCached === "number" && Number.isFinite(rawCached) && rawCached >= 0
      ? Math.min(inputTokens, rawCached)
      : 0;

  return { inputTokens, outputTokens, cachedInputTokens };
}

async function loadBenchmark(): Promise<MuseBenchmarkCase[]> {
  const parsed = JSON.parse(await readFile(FIXTURE_PATH, "utf8"));
  const cases = parsed?.cases as MuseBenchmarkCase[];
  const errors = validateMuseBenchmarkCases(cases);
  if (errors.length > 0) {
    throw new Error(`Invalid benchmark fixture: ${errors.join(" ")}`);
  }
  return cases;
}

async function preflight(cases: MuseBenchmarkCase[]): Promise<void> {
  const unreviewed = unreviewedMuseBenchmarkCaseIds(cases);
  console.log(
    JSON.stringify(
      {
        mode: "preflight",
        benchmarkCases: cases.length,
        reviewedCases: cases.length - unreviewed.length,
        pendingHumanReview: unreviewed.length,
        liveApiCalls: 0,
        databaseConnections: 0,
        customerChatRoutesUsed: 0,
        result: unreviewed.length
          ? "READY_FOR_REVIEW; live run is blocked until every case has reviewedBy."
          : "READY_FOR_EXPLICIT_LIVE_RUN; no API call was made.",
      },
      null,
      2,
    ),
  );
}

async function runLive(cases: MuseBenchmarkCase[]): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Live evaluation is blocked in production.");
  }
  if (!hasFlag("--confirm-billable")) {
    throw new Error(
      "Live requests can incur provider charges. Add --confirm-billable to confirm this run.",
    );
  }
  if (process.env.META_MUSE_PILOT_ENABLED !== "true") {
    throw new Error("Set META_MUSE_PILOT_ENABLED=true only in the isolated test environment.");
  }
  const museApiKey = process.env.META_MUSE_API_KEY?.trim();
  if (!museApiKey) {
    throw new Error("META_MUSE_API_KEY is not configured; no requests were sent.");
  }

  const unreviewed = unreviewedMuseBenchmarkCaseIds(cases);
  if (unreviewed.length > 0) {
    throw new Error(
      `Human review is required before paid evaluation. Pending case IDs: ${unreviewed.join(", ")}`,
    );
  }

  const inputPrice = readOptionalPrice("BASELINE_INPUT_USD_PER_MILLION");
  const outputPrice = readOptionalPrice("BASELINE_OUTPUT_USD_PER_MILLION");
  const cachedInputPrice = readOptionalPrice("BASELINE_CACHED_INPUT_USD_PER_MILLION");
  const baselinePrices =
    inputPrice === undefined || outputPrice === undefined
      ? undefined
      : {
          inputUsdPerMillion: inputPrice,
          outputUsdPerMillion: outputPrice,
          ...(cachedInputPrice === undefined
            ? {}
            : { cachedInputUsdPerMillion: cachedInputPrice }),
        };

  const results = [];
  for (const item of cases) {
    const messages = buildMessages(item);
    let baseline: any;
    const baselineStartedAt = performance.now();
    try {
      const response = await callBaseline(messages);
      baseline = {
        provider: response.provider,
        model: response.model,
        text: response.text,
        usage: response.usage,
        elapsedMs: response.elapsedMs,
        costUsd: calculateBaselineCostUsd(response.usage, baselinePrices),
      };
    } catch (error) {
      baseline = {
        text: null,
        usage: null,
        elapsedMs: Math.max(0, performance.now() - baselineStartedAt),
        costUsd: null,
        error: safeError(error),
      };
    }

    let muse: any;
    try {
      const response = await createMetaMusePilotCompletion({
        apiKey: museApiKey,
        messages,
        maxTokens: 600,
      });
      muse = {
        model: "muse-spark-1.3",
        mode: "standard",
        text: response.text,
        usage: response.usage,
        elapsedMs: response.elapsedMs,
        costUsd: response.usage
          ? calculateMuseSparkStandardCostUsd(response.usage)
          : null,
      };
    } catch (error) {
      muse = {
        model: "muse-spark-1.3",
        mode: "standard",
        text: null,
        usage: null,
        costUsd: null,
        error: safeError(error),
      };
    }

    results.push({
      id: item.id,
      question: item.question,
      sourceContext: item.sourceContext,
      expectedFacts: item.expectedFacts,
      sourceRef: item.sourceRef,
      reviewedBy: item.reviewedBy,
      baseline,
      muse,
      humanScore: { baseline: null, muse: null },
    });
  }

  const report = {
    status: "AWAITING_HUMAN_SCORING",
    createdAt: new Date().toISOString(),
    benchmarkVersion: 1,
    dataBoundary: "Public source excerpts only; no user data or application database.",
    museMode: "Standard",
    pricing: {
      museSparkStandard: {
        inputUsdPerMillion: 1.25,
        cachedInputUsdPerMillion: 0.15,
        outputUsdPerMillion: 4.25,
        source: "https://dev.meta.ai/docs/pricing-rate-limits",
        checkedOn: "2026-12-06",
      },
      baseline: baselinePrices ?? null,
      baselineCostNote: baselinePrices
        ? "Calculated from the supplied current provider rates."
        : "Not calculated: set current baseline price environment values before comparing cost.",
    },
    results,
  };

  await mkdir(OUTPUT_DIR, { recursive: true });
  const filename = `sbu-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  const outputPath = path.join(OUTPUT_DIR, filename);
  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, {
    mode: 0o600,
  });

  const museFailures = results.filter((item: any) => item.muse.error).length;
  const baselineFailures = results.filter((item: any) => item.baseline.error).length;
  const museCostUsd = results.every((item: any) => item.muse.costUsd !== null)
    ? results.reduce((sum: number, item: any) => sum + item.muse.costUsd, 0)
    : null;
  const baselineCostUsd =
    baselinePrices === undefined ||
    !results.every((item: any) => item.baseline.costUsd !== null)
      ? null
      : results.reduce((sum: number, item: any) => sum + item.baseline.costUsd, 0);

  console.log(
    JSON.stringify(
      {
        mode: "live-evaluation",
        cases: results.length,
        museFailures,
        baselineFailures,
        museMeasuredCostUsd:
          museCostUsd === null ? null : Number(museCostUsd.toFixed(8)),
        baselineMeasuredCostUsd:
          baselineCostUsd === null ? null : Number(baselineCostUsd.toFixed(8)),
        reportPath: outputPath,
        status: "AWAITING_HUMAN_SCORING",
        noDatabaseUsed: true,
      },
      null,
      2,
    ),
  );
}

async function main(): Promise<void> {
  const cases = await loadBenchmark();
  if (hasFlag("--live")) {
    await runLive(cases);
  } else {
    await preflight(cases);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Pilot evaluation failed.");
  process.exitCode = 1;
});
