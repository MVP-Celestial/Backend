import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatGroq } from "@langchain/groq";
import { HumanMessage, AIMessage } from "@langchain/core/messages";
import { tool } from "@langchain/core/tools";
import { createAgent } from "langchain";
import { searchInternet } from "./internet.service.js";
import * as z from "zod";
import { AsyncLocalStorage } from "node:async_hooks";

// Carries a per-request `onStatus` callback into the tool, so real agent
// activity (a web search starting / finishing) can be reported to the client.
const statusContext = new AsyncLocalStorage();
// Collect the pages the search tool actually returned, so the answer can cite them.
const collectCitations = (raw) => {
  const store = statusContext.getStore();
  if (!store) return;
  try {
    const results = JSON.parse(raw)?.results || [];
    for (const r of results) {
      if (!r?.url || store.citations.some((c) => c.url === r.url)) continue;
      store.citations.push({
        title: String(r.title || r.url).slice(0, 300),
        url: r.url,
        snippet: String(r.content || "").replace(/\s+/g, " ").trim().slice(0, 400),
      });
    }
  } catch { /* not JSON: nothing to cite */ }
};

const reportStatus = (state) => {
  try { statusContext.getStore()?.onStatus?.(state); } catch { /* never break the request */ }
};

// Groq models are only offered when a key is configured.
function groqModels(list) {
  if (!process.env.GROQ_API_KEY) return [];
  return list.map((m) => ({
    ...m,
    create: () => new ChatGroq({ model: m.id, apiKey: process.env.GROQ_API_KEY, temperature: 0.3 }),
  }));
}

// ---- Model registry ---------------------------------------------------
// The ONLY models users can pick. The frontend reads this list from
// GET /api/chat/models, and sendMessage rejects any id not listed here.
// To add a model: add an entry (it must be enabled for your API key).
export const MODELS = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    description: "Fast, lightweight answers",
    create: () => new ChatGoogleGenerativeAI({
      model: "gemini-3.5-flash-lite",
      apiKey: process.env.GEMINI_API_KEY,
    }),
  },

  // Free open-weight models served by Groq (free tier, needs GROQ_API_KEY).
  // All three are Groq production models with tool calling, so web search works.
  ...groqModels([
    { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B", description: "Meta · open-weight, strong all-rounder" },
    { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B", description: "OpenAI · open-weight, reasoning" },
    { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B", description: "OpenAI · open-weight, fastest" },
  ]),
];

export const DEFAULT_MODEL_ID = MODELS[0].id;

export const listModels = () =>
  MODELS.map(({ id, label, description }) => ({ id, label, description }));

export const isValidModel = (id) => MODELS.some((m) => m.id === id);

// Plain one-shot completion (no tools) for internal jobs like market summaries.
export async function completeText(prompt, model = DEFAULT_MODEL_ID) {
  const entry = MODELS.find((m) => m.id === model) || MODELS[0];
  const res = await entry.create().invoke([new HumanMessage(prompt)]);
  return typeof res.content === "string" ? res.content : res.text || "";
}


export async function generateResponse(message, { onStatus, model = DEFAULT_MODEL_ID } = {}) {
  const messages = Array.isArray(message)
    ? message.map((msg) => {
        if (msg.role === "user") return new HumanMessage(msg.content);
        if (msg.role === "ai" || msg.role === "assistant") return new AIMessage(msg.content);
        return new HumanMessage(msg.content);
      })
    : [new HumanMessage(message)];

  // Returns { content, citations }. citations = pages the web search returned.
  // Transient provider errors (rate limit, overload, network) are retried twice.
  const DELAYS = [1500, 4000];
  for (let attempt = 0; ; attempt++) {
    const store = { onStatus, citations: [] };
    try {
      const response = await statusContext.run(store, () => getAgent(model).invoke({ messages }));
      const result = response.messages?.at(-1);
      const content = typeof result?.content === "string" ? result.content : result?.text || "";
      if (!content.trim()) throw Object.assign(new Error("The model returned an empty answer"), { kind: "empty" });
      return { content, citations: store.citations.slice(0, 12) };
    } catch (error) {
      const kind = classifyModelError(error);
      console.error(`Agent request failed (${model}, attempt ${attempt + 1}, ${kind}):`, error.message);
      if (["rate_limit", "overloaded", "network", "empty"].includes(kind) && attempt < DELAYS.length) {
        await new Promise((r) => setTimeout(r, DELAYS[attempt]));
        continue;
      }
      throw Object.assign(error, { kind });
    }
  }
}

// Sort provider errors into a few kinds the API can explain to the user.
export function classifyModelError(error) {
  if (error?.kind) return error.kind;
  const status = error?.status ?? error?.response?.status;
  const msg = String(error?.message || "");
  if (status === 429 || /rate.?limit|quota|resource.?exhausted|too many requests/i.test(msg)) return "rate_limit";
  if (status === 503 || status === 500 || /overloaded|unavailable|internal error/i.test(msg)) return "overloaded";
  if (status === 401 || status === 403 || /api key|permission|unauthori[sz]ed/i.test(msg)) return "auth";
  if (status === 404 || /not found|is not supported|unknown model/i.test(msg)) return "model";
  if (/fetch failed|ECONN|ETIMEDOUT|ENOTFOUND|socket hang up|network/i.test(msg)) return "network";
  return "unknown";
}

const searchInternetTool = tool(async (input) => {
  reportStatus("searching");
  try {
    const raw = await searchInternet(input);
    collectCitations(raw);
    return raw;
  } finally {
    // the model now reads the results and writes the answer
    reportStatus("composing");
  }
}, {
  name: "searchInternet",
  description: "Search the internet for current information.",
  schema: z.object({
    query: z.string().min(1),
  }),
});

const SYSTEM_PROMPT =
    "You are a helpful assistant. For questions asking for current, live, latest, today's, or real-time information—including prices, markets, news, weather, and events—you must call searchInternet before answering. Use the search results to answer and mention when the information was retrieved. Do not claim that you lack internet access if the search tool is available.";

// One agent per model, created lazily and reused.
const agents = new Map();
function getAgent(modelId) {
  const entry = MODELS.find((m) => m.id === modelId) || MODELS[0];
  if (!agents.has(entry.id)) {
    agents.set(entry.id, createAgent({
      model: entry.create(),
      tools: [searchInternetTool],
      systemPrompt: SYSTEM_PROMPT,
    }));
  }
  return agents.get(entry.id);
}
