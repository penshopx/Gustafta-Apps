import { useEffect, useRef, useState } from "react";
import type { MiniAppType } from "@shared/schema";

export type BuilderToolCategory = "generator" | "calculator" | "tracker" | "connector";
export type BuilderWizardTool = {
  key: string;
  name: string;
  description: string;
  type: MiniAppType;
  category: BuilderToolCategory;
  icon: string;
  config: Record<string, unknown>;
};

export type AiBuilderWizardDraft = {
  domain: {
    name: string;
    voicePrompt: string;
    finalRule1: string;
    finalRule2: string;
    finalRule3: string;
  };
  module: {
    name: string;
    description: string;
    goal: string;
  };
  agent: {
    name: string;
    persona: string;
    systemPrompt: string;
    mode: "standalone" | "suite";
    isOrchestrator: boolean;
  };
  tools: BuilderWizardTool[];
  allowedToolKeys: string[];
};

const STORAGE_KEY = "gustafta_ai_builder_wizard_draft_v1";

export const EMPTY_AI_BUILDER_WIZARD_DRAFT: AiBuilderWizardDraft = {
  domain: { name: "", voicePrompt: "", finalRule1: "", finalRule2: "", finalRule3: "" },
  module: { name: "", description: "", goal: "" },
  agent: { name: "", persona: "", systemPrompt: "", mode: "standalone", isOrchestrator: false },
  tools: [],
  allowedToolKeys: [],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function restoreDraft(raw: unknown): AiBuilderWizardDraft | null {
  if (!isRecord(raw)) return null;
  const domain = isRecord(raw.domain) ? raw.domain : {};
  const module = isRecord(raw.module) ? raw.module : {};
  const agent = isRecord(raw.agent) ? raw.agent : {};
  const tools = Array.isArray(raw.tools) ? raw.tools : [];
  const safeTools: BuilderWizardTool[] = tools.flatMap((item) => {
    if (!isRecord(item) || typeof item.key !== "string" || typeof item.name !== "string") return [];
    if (typeof item.type !== "string" || typeof item.category !== "string") return [];
    return [{
      key: item.key.slice(0, 80),
      name: item.name.slice(0, 120),
      description: typeof item.description === "string" ? item.description.slice(0, 500) : "",
      type: item.type as MiniAppType,
      category: item.category as BuilderToolCategory,
      icon: typeof item.icon === "string" ? item.icon.slice(0, 80) : "app",
      config: isRecord(item.config) ? item.config : {},
    }];
  });
  const toolKeys = new Set(safeTools.map((tool) => tool.key));
  const mode = agent.mode === "suite" ? "suite" : "standalone";
  return {
    domain: {
      name: typeof domain.name === "string" ? domain.name.slice(0, 120) : "",
      voicePrompt: typeof domain.voicePrompt === "string" ? domain.voicePrompt.slice(0, 4000) : "",
      finalRule1: typeof domain.finalRule1 === "string" ? domain.finalRule1.slice(0, 500) : "",
      finalRule2: typeof domain.finalRule2 === "string" ? domain.finalRule2.slice(0, 500) : "",
      finalRule3: typeof domain.finalRule3 === "string" ? domain.finalRule3.slice(0, 500) : "",
    },
    module: {
      name: typeof module.name === "string" ? module.name.slice(0, 120) : "",
      description: typeof module.description === "string" ? module.description.slice(0, 1000) : "",
      goal: typeof module.goal === "string" ? module.goal.slice(0, 1000) : "",
    },
    agent: {
      name: typeof agent.name === "string" ? agent.name.slice(0, 120) : "",
      persona: typeof agent.persona === "string" ? agent.persona.slice(0, 2000) : "",
      systemPrompt: typeof agent.systemPrompt === "string" ? agent.systemPrompt.slice(0, 12000) : "",
      mode,
      isOrchestrator: mode === "suite" && agent.isOrchestrator === true,
    },
    tools: safeTools.slice(0, 30),
    allowedToolKeys: Array.isArray(raw.allowedToolKeys)
      ? raw.allowedToolKeys.filter((key): key is string => typeof key === "string" && toolKeys.has(key)).slice(0, 30)
      : [],
  };
}

export function useAiBuilderWizard() {
  const [draft, setDraft] = useState<AiBuilderWizardDraft>(EMPTY_AI_BUILDER_WIZARD_DRAFT);
  const [step, setStep] = useState(1);
  const [restored, setRestored] = useState(false);
  const booted = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = restoreDraft(JSON.parse(raw));
        if (parsed) setDraft(parsed);
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    } finally {
      booted.current = true;
      setRestored(true);
    }
  }, []);

  useEffect(() => {
    if (!booted.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Draft persistence is best-effort; server save remains the source of truth.
    }
  }, [draft]);

  function reset() {
    setDraft(EMPTY_AI_BUILDER_WIZARD_DRAFT);
    setStep(1);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore unavailable browser storage.
    }
  }

  return { draft, setDraft, step, setStep, restored, reset };
}
