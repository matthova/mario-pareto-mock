/* ============================================================
   Illustrative snapshot of the LLM landscape — July 2026.
   Numbers are rounded, blended composites in the style of
   public leaderboards (Artificial Analysis et al.); they are
   NOT live benchmark results. See the methodology note.

   Metrics:
     intel    — intelligence index, 0–100, higher is better
     cost     — blended price, USD per 1M tokens (3:1 in:out), lower is better
     latency  — median seconds to first answer token (incl. thinking), lower is better
   ============================================================ */

const LABS = {
  anthropic: { name: "Anthropic",    slot: 1 },
  openai:    { name: "OpenAI",       slot: 2 },
  google:    { name: "Google",       slot: 3 },
  xai:       { name: "xAI",          slot: 4 },
  open:      { name: "Open weights", slot: 5 },
  other:     { name: "Other",        slot: 6 },
};

const METRICS = {
  intel:   { label: "Performance", unit: "intelligence index", better: "higher", scale: "linear", fmt: v => v.toFixed(0) },
  cost:    { label: "Price",       unit: "$ / 1M tokens",      better: "lower",  scale: "log",    fmt: v => v < 1 ? "$" + v.toFixed(2) : "$" + v.toFixed(v < 10 ? 1 : 0) },
  latency: { label: "Latency",     unit: "seconds to first answer token", better: "lower", scale: "log", fmt: v => v < 10 ? v.toFixed(1) + "s" : v.toFixed(0) + "s" },
};

/* Flagship configuration of each model (the config its lab leads with). */
const MODELS = [
  // Anthropic
  { id: "fable5",    name: "Claude Fable 5",     lab: "anthropic", intel: 60, cost: 20.0,  latency: 48,  reasoning: true },
  { id: "opus48",    name: "Claude Opus 4.8",    lab: "anthropic", intel: 56, cost: 10.0,  latency: 42,  reasoning: true },
  { id: "opus47",    name: "Claude Opus 4.7",    lab: "anthropic", intel: 54, cost: 10.0,  latency: 45,  reasoning: true },
  { id: "sonnet5",   name: "Claude Sonnet 5",    lab: "anthropic", intel: 53, cost: 7.5,   latency: 34,  reasoning: true },
  { id: "sonnet46",  name: "Claude Sonnet 4.6",  lab: "anthropic", intel: 48, cost: 7.5,   latency: 37,  reasoning: true },
  { id: "haiku45",   name: "Claude Haiku 4.5",   lab: "anthropic", intel: 36, cost: 2.0,   latency: 3.2, reasoning: true },
  // OpenAI
  { id: "gpt55",     name: "GPT-5.5",            lab: "openai",    intel: 55, cost: 11.25, latency: 58,  reasoning: true },
  { id: "gpt54",     name: "GPT-5.4",            lab: "openai",    intel: 51, cost: 5.6,   latency: 39,  reasoning: true },
  { id: "gpt55mini", name: "GPT-5.5 mini",       lab: "openai",    intel: 44, cost: 1.1,   latency: 16,  reasoning: true },
  { id: "gpt55nano", name: "GPT-5.5 nano",       lab: "openai",    intel: 30, cost: 0.35,  latency: 4.5, reasoning: true },
  // Google
  { id: "gem31pro",   name: "Gemini 3.1 Pro",        lab: "google", intel: 54, cost: 4.5,  latency: 21,  reasoning: true },
  { id: "gem31flash", name: "Gemini 3.1 Flash",      lab: "google", intel: 46, cost: 0.85, latency: 7.5, reasoning: true },
  { id: "gem25lite",  name: "Gemini 2.5 Flash-Lite", lab: "google", intel: 27, cost: 0.15, latency: 0.4, reasoning: false },
  // xAI
  { id: "grok42",     name: "Grok 4.2",      lab: "xai", intel: 52, cost: 7.5, latency: 41, reasoning: true },
  { id: "grok42fast", name: "Grok 4.2 Fast", lab: "xai", intel: 45, cost: 1.6, latency: 9,  reasoning: true },
  // Open weights
  { id: "dsv4",     name: "DeepSeek V4",   lab: "open", intel: 50, cost: 0.55, latency: 68,  reasoning: true },
  { id: "kimi26",   name: "Kimi K2.6",     lab: "open", intel: 51, cost: 1.1,  latency: 46,  reasoning: true },
  { id: "qwen35max",name: "Qwen3.5 Max",   lab: "open", intel: 49, cost: 1.4,  latency: 31,  reasoning: true },
  { id: "llama45",  name: "Llama 4.5",     lab: "open", intel: 42, cost: 0.9,  latency: 1.5, reasoning: false },
  { id: "qwen35s",  name: "Qwen3.5 0.8B",  lab: "open", intel: 12, cost: 0.01, latency: 0.5, reasoning: false },
  // Other
  { id: "mercury2", name: "Mercury 2",       lab: "other", intel: 30, cost: 0.5, latency: 0.6, reasoning: false },
  { id: "mistral3", name: "Mistral Large 3", lab: "other", intel: 43, cost: 2.0, latency: 5.5, reasoning: false },
  { id: "nova2pro", name: "Nova 2 Pro",      lab: "other", intel: 41, cost: 1.7, latency: 4.8, reasoning: false },
];

/* Effort ladders — every configuration you can actually deploy.
   Reasoning models expose effort levels; each trades intelligence
   for cost and latency in a model-specific way. */
const EFFORTS = [
  { key: "max",    dIntel: 0,   fCost: 1.0,  fLat: 1.0  },
  { key: "high",   dIntel: -2,  fCost: 0.68, fLat: 0.55 },
  { key: "medium", dIntel: -5,  fCost: 0.45, fLat: 0.32 },
  { key: "low",    dIntel: -9,  fCost: 0.3,  fLat: 0.16 },
  { key: "minimal",dIntel: -14, fCost: 0.22, fLat: 0.05 },
];

const VARIANTS = (() => {
  const out = [];
  let n = 0;
  for (const m of MODELS) {
    if (!m.reasoning) {
      out.push({ ...m, id: m.id + ":default", base: m.id, config: "default" });
      continue;
    }
    for (const e of EFFORTS) {
      // deterministic per-model wobble so ladders aren't parallel clones
      n++;
      const w = ((n * 7919) % 13) / 13 - 0.5; // -0.5..0.5
      out.push({
        ...m,
        id: m.id + ":" + e.key,
        base: m.id,
        config: e.key,
        name: m.name + " (" + e.key + ")",
        intel: Math.max(6, m.intel + e.dIntel + Math.round(w * 2)),
        cost: +(m.cost * e.fCost * (1 + w * 0.12)).toFixed(3),
        latency: +(m.latency * e.fLat * (1 + w * 0.2)).toFixed(2),
      });
    }
  }
  return out;
})();

/* Dominance: a beats b if a is at least as good on every metric
   and strictly better on at least one. */
function beats(a, b, keys) {
  let strict = false;
  for (const k of keys) {
    const higherBetter = METRICS[k].better === "higher";
    const av = a[k], bv = b[k];
    if (higherBetter ? av < bv : av > bv) return false;
    if (higherBetter ? av > bv : av < bv) strict = true;
  }
  return strict;
}

function paretoFront(points, keys) {
  return points.filter(p => !points.some(q => q !== p && beats(q, p, keys)));
}
