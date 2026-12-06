import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  calculateBaselineCostUsd,
  calculateMuseSparkStandardCostUsd,
  createMetaMusePilotCompletion,
  META_MUSE_CHAT_COMPLETIONS_URL,
  META_MUSE_MODEL,
  normalizeMuseUsage,
  unreviewedMuseBenchmarkCaseIds,
  validateMuseBenchmarkCases,
  type MuseBenchmarkCase,
} from "../server/lib/meta-muse-pilot.js";

const FIXTURE_PATH = new URL("../scripts/fixtures/meta-muse-sbu-benchmark.json", import.meta.url);

async function readCases(): Promise<MuseBenchmarkCase[]> {
  const parsed = JSON.parse(await readFile(FIXTURE_PATH, "utf8"));
  return parsed.cases;
}

test("SBU benchmark has 20 sourced cases and requires human review", async () => {
  const cases = await readCases();
  assert.deepEqual(validateMuseBenchmarkCases(cases), []);
  assert.equal(cases.length, 20);
  assert.equal(new Set(cases.map((item) => item.id)).size, 20);
  assert.equal(unreviewedMuseBenchmarkCaseIds(cases).length, 20);
});

test("benchmark validation rejects missing evidence and duplicate case ids", () => {
  const cases = [
    {
      id: "same",
      question: "Question",
      sourceContext: "Evidence",
      expectedFacts: ["Expected fact"],
      sourceRef: "source.md:1",
      reviewedBy: null,
    },
    {
      id: "same",
      question: "Question",
      sourceContext: "",
      expectedFacts: [],
      sourceRef: "",
      reviewedBy: null,
    },
  ];

  const errors = validateMuseBenchmarkCases(cases);
  assert.ok(errors.some((error) => error.includes("exactly 20")));
  assert.ok(errors.some((error) => error.includes("Duplicate")));
  assert.ok(errors.some((error) => error.includes("source context")));
  assert.ok(errors.some((error) => error.includes("source reference")));
  assert.ok(errors.some((error) => error.includes("expected facts")));
});

test("Muse usage normalization clamps cached tokens to input tokens", () => {
  assert.deepEqual(
    normalizeMuseUsage({
      prompt_tokens: 100,
      completion_tokens: 25,
      prompt_tokens_details: { cached_tokens: 140 },
    }),
    { inputTokens: 100, outputTokens: 25, cachedInputTokens: 100 },
  );
  assert.equal(normalizeMuseUsage({ prompt_tokens: -1, completion_tokens: 2 }), null);
});

test("Muse Spark standard cost uses uncached, cached, and output rates", () => {
  assert.equal(
    calculateMuseSparkStandardCostUsd({
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
      cachedInputTokens: 500_000,
    }),
    4.95,
  );
});

test("baseline cost remains unknown unless current rates are supplied", () => {
  const usage = { inputTokens: 1_000_000, outputTokens: 500_000 };
  assert.equal(calculateBaselineCostUsd(usage), null);
  assert.equal(
    calculateBaselineCostUsd(usage, {
      inputUsdPerMillion: 2,
      outputUsdPerMillion: 8,
    }),
    6,
  );
});

test("Meta Muse adapter uses fixed official endpoint and Standard model", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const mockFetch: typeof fetch = async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: "Jawaban dari konteks publik." } }],
        usage: {
          prompt_tokens: 150,
          completion_tokens: 30,
          prompt_tokens_details: { cached_tokens: 40 },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  const result = await createMetaMusePilotCompletion({
    apiKey: "test-only-key",
    messages: [{ role: "user", content: "Pertanyaan uji." }],
    fetchImpl: mockFetch,
  });

  assert.equal(requestUrl, META_MUSE_CHAT_COMPLETIONS_URL);
  assert.equal(requestInit?.method, "POST");
  assert.equal(
    (requestInit?.headers as Record<string, string>).authorization,
    "Bearer test-only-key",
  );
  const body = JSON.parse(String(requestInit?.body));
  assert.equal(body.model, META_MUSE_MODEL);
  assert.equal(body.temperature, 0);
  assert.equal(body.max_completion_tokens, 600);
  assert.equal(result.text, "Jawaban dari konteks publik.");
  assert.deepEqual(result.usage, {
    inputTokens: 150,
    outputTokens: 30,
    cachedInputTokens: 40,
  });
  assert.ok(result.elapsedMs >= 0);
});

test("Meta Muse adapter does not include provider response body in errors", async () => {
  const mockFetch: typeof fetch = async () =>
    new Response("private provider details", { status: 429 });

  await assert.rejects(
    () =>
      createMetaMusePilotCompletion({
        apiKey: "test-only-key",
        messages: [{ role: "user", content: "Question" }],
        fetchImpl: mockFetch,
      }),
    (error: any) => {
      assert.equal(error.status, 429);
      assert.equal(error.message, "Meta Model API returned HTTP 429.");
      assert.equal(error.message.includes("private provider details"), false);
      return true;
    },
  );
});

test("Meta Muse adapter rejects invalid output limits before making a request", async () => {
  let fetchCalls = 0;
  const mockFetch: typeof fetch = async () => {
    fetchCalls++;
    return new Response("{}", { status: 200 });
  };

  await assert.rejects(
    () =>
      createMetaMusePilotCompletion({
        apiKey: "test-only-key",
        messages: [{ role: "user", content: "Question" }],
        maxTokens: 1201,
        fetchImpl: mockFetch,
      }),
    /between 1 and 1200 tokens/,
  );
  assert.equal(fetchCalls, 0);
});
