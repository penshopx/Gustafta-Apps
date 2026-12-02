import type { Express, Request, Response } from "express";
import { z } from "zod";
import { isAuthenticated } from "./replit_integrations/auth";
import { storage } from "./storage";
import { isAgentQuotaAdmin, withAgentCreationQuota } from "./lib/agent-quota";
import { insertAgentSchema, insertBigIdeaSchema, insertMiniAppSchema, insertSeriesSchema, miniAppTypeSchema } from "@shared/schema";

const wizardToolSchema = z.object({
  key: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  description: z.string().max(500).default(""),
  type: miniAppTypeSchema,
  category: z.enum(["generator", "calculator", "tracker", "connector"]),
  icon: z.string().max(80).default("app"),
  config: z.record(z.any()).default({}),
});

export const wizardPayloadSchema = z.object({
  domain: z.object({
    name: z.string().trim().min(2).max(120),
    voicePrompt: z.string().trim().min(10).max(4000),
    finalRule1: z.string().trim().min(3).max(500),
    finalRule2: z.string().trim().min(3).max(500),
    finalRule3: z.string().trim().min(3).max(500),
  }),
  module: z.object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().min(5).max(1000),
    goal: z.string().trim().max(1000).default(""),
  }),
  agent: z.object({
    name: z.string().trim().min(2).max(120),
    persona: z.string().trim().min(5).max(2000),
    systemPrompt: z.string().trim().min(20).max(12000),
    mode: z.enum(["standalone", "suite"]),
    isOrchestrator: z.boolean().default(false),
  }),
  tools: z.array(wizardToolSchema).max(30),
  allowedToolKeys: z.array(z.string().min(1).max(80)).max(30),
}).superRefine((value, ctx) => {
  const keys = new Set(value.tools.map((tool) => tool.key));
  if (keys.size !== value.tools.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["tools"], message: "Ada alat bantu yang terduplikasi." });
  }
  if (value.allowedToolKeys.some((key) => !keys.has(key))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["allowedToolKeys"], message: "Pilihan alat agen tidak sesuai dengan Tool Pool." });
  }
  if (value.agent.isOrchestrator && value.agent.mode !== "suite") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["agent", "isOrchestrator"], message: "Orkestrator hanya tersedia pada mode MultiClaw Suite." });
  }
});

function sessionUserId(req: Request): string {
  const user = req.user as any;
  return user?.claims?.sub || user?.id || "";
}

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "series";
}

export function registerAiBuilderWizardRoutes(app: Express): void {
  app.post("/api/ai-builder/wizard", isAuthenticated, async (req: Request, res: Response) => {
    const userId = sessionUserId(req);
    if (!userId) return res.status(401).json({ error: "Sesi tidak valid. Silakan masuk kembali." });

    const parsed = wizardPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Periksa kembali data pada setiap langkah.",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const data = parsed.data;
    try {
      const result = await withAgentCreationQuota(
        storage,
        userId,
        1,
        isAgentQuotaAdmin(userId),
        async (txStorage: any) => {
          const seriesInput = insertSeriesSchema.parse({
            name: data.domain.name,
            slug: slugify(data.domain.name),
            description: data.domain.name,
            voicePrompt: data.domain.voicePrompt,
            finalRule1: data.domain.finalRule1,
            finalRule2: data.domain.finalRule2,
            finalRule3: data.domain.finalRule3,
            isPublic: false,
            isFeatured: false,
          });
          const domain = await txStorage.createSeries(seriesInput, userId);

          const moduleInput = insertBigIdeaSchema.parse({
            name: data.module.name,
            type: "idea",
            description: data.module.description,
            goals: data.module.goal ? [data.module.goal] : [],
            expectedOutcome: data.module.goal,
            seriesId: String(domain.id),
          });
          const module = await txStorage.createBigIdea(moduleInput);

          const agentInput = insertAgentSchema.parse({
            name: data.agent.name,
            description: data.module.description,
            personality: data.agent.persona,
            systemPrompt: data.agent.systemPrompt,
            bigIdeaId: String(module.id),
            agentMode: data.agent.mode,
            isOrchestrator: data.agent.isOrchestrator,
            orchestratorRole: data.agent.isOrchestrator
              ? "orchestrator"
              : data.agent.mode === "suite" ? "specialist" : "standalone",
            agenticMode: data.agent.mode === "suite",
          });
          const agent = await txStorage.createAgent({ ...agentInput, userId } as any);

          const createdTools = [];
          for (const tool of data.tools) {
            const toolInput = insertMiniAppSchema.parse({
              agentId: String(agent.id),
              bigIdeaId: String(module.id),
              toolCategory: tool.category,
              name: tool.name,
              description: tool.description,
              type: tool.type,
              config: tool.config,
              icon: tool.icon,
            });
            const created = await txStorage.createMiniApp(toolInput);
            createdTools.push({ ...created, key: tool.key });
          }

          const allowedMiniAppIds = createdTools
            .filter((tool) => data.allowedToolKeys.includes(tool.key))
            .map((tool) => Number(tool.id))
            .filter((id) => Number.isSafeInteger(id) && id > 0);

          await txStorage.updateAgent(String(agent.id), { allowedMiniAppIds } as any);

          return {
            domain: { id: String(domain.id), name: domain.name },
            module: { id: String(module.id), name: module.name },
            agent: { id: String(agent.id), name: agent.name },
            tools: createdTools.map(({ key, id, name, toolCategory }) => ({
              key,
              id: String(id),
              name,
              category: toolCategory,
            })),
          };
        },
      );

      if (!result.allowed) return res.status(result.denial.status).json(result.denial.body);
      return res.status(201).json(result.value);
    } catch (error: any) {
      console.error("[ai-builder-wizard] save failed:", error?.message || error);
      return res.status(500).json({ error: "Gagal menyimpan rancangan. Data Anda tetap tersimpan sebagai draf di browser." });
    }
  });
}
