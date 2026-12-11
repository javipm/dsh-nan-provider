/**
 * Manual corrections over the shipped NaN catalog.
 *
 * Ported from `pi-nan-provider/scripts/manual-overrides.ts` — MIT,
 * Copyright (c) 2026 gtrabanco (see NOTICE) — where the values were measured
 * against the live gateway (issues #16, #20, #34). They are provenance notes
 * for maintainers; nothing here is invented:
 *
 * - glm5.4 (NaN 2026-12-11): 1,048,576 context, answers up to 131,072 and
 *   reasoning counts inside `max_tokens`; text+image. "It always reasons":
 *   `none`/`minimal` are applied as `low` and `medium` as `high`, so only the
 *   documented low/high/max ladder is declared, with no `off` (docs checked
 *   2026-12-11).
 * - claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5 (NaN 2026-12-11):
 *   "1M token context" with no exact count, so the vendor value 1,000,000 is
 *   used; answers up to 128,000, reasoning inside `max_tokens`; text+image;
 *   `none` turns reasoning off and low/medium/high/max are documented
 *   (`minimal` -> `low`, `xhigh` -> `max`).
 * - gpt-6-astra, gpt-6.1-sol, gpt-6.1-terra are left out on purpose: their
 *   function tools only work on /v1/responses (Terra only with reasoning off on
 *   chat/completions), and this provider speaks chat/completions.
 * - glm5.3: shallowest documented effort is `low`, so `off` sends `low`; the
 *   docs do not list `minimal` for this model.
 * - glm5.3-flash: `none` does NOT stop reasoning (13k reasoning tokens
 *   measured); `minimal` does, so `off` sends `minimal`.
 * - deepseek-v4-flash: a reasoning model. `none` turns thinking off; the
 *   documented ladder (minimal…max) is accepted, though the gateway may treat
 *   the depth as a hint. Declared in full so the UI treats it as reasoning and
 *   `off` sends `none` — it is NOT a non-reasoning model.
 * - kimi-k3.1-pro, qwen3.8-max, deepseek-v4-pro, hy4: reasoning models whose
 *   effort translation is unmeasured; the shipped ladders are kept rather than
 *   claiming `false` (which would say "does not reason at all").
 * - qwen4-35b-a3b (added by NaN 2026-12-04, pi-nan-provider 1.8.2): 262,144
 *   context and 65,536 max answer, reasoning included, so plain `max_tokens`
 *   bounds the total; text+image; reasons by default and `none` turns it off
 *   (docs card, checked 2026-12-05). The docs keep it out of the effort table
 *   ("takes reasoning_effort like any other model, but how each level behaves
 *   is not part of this contract"), so it gets the same unmeasured ladder as
 *   kimi/hy4: DSH needs at least one level beyond `off`.
 * - qwen4-max (NaN 2026-11-17): 1,000,000 context (vendor value, same rule as
 *   qwen3.8-max), "Max answer 131K" and `max_tokens` bounds the total;
 *   text+image; `none` turns it off and the docs list minimal…max, xhigh
 *   included, so the full ladder is declared.
 * - hy4-flash (NaN 2026-11-17): 1,048,576 context, "Max answer 64K" (65,536)
 *   and `max_tokens` bounds reasoning plus answer; text+image; reasons by
 *   default and `none` turns it off. Out of the effort table like hy4, so it
 *   gets the same unmeasured low…max ladder.
 * - qwen3.8-max: the docs say `max_tokens` only bounds the visible answer and
 *   the reasoning comes on top; `max_completion_tokens` caps the total (and the
 *   cost), so it is sent instead (docs checked 2026-12-05).
 * - qwen3.8-flash: `max_tokens` does not bound the reasoning phase on this
 *   model; `max_completion_tokens` does (maintainer-confirmed, issue #34).
 *   The shipped compat already reflects it; kept here as a pin.
 */
/**
 * Numbers aligned with NaN's own CLI (`internal/models/models.go`, measured
 * against the proxy 2026-09-11), which is the vendor's authoritative table:
 * 32,768 output on every 1M model, deepseek's 1,048,575 window, glm5.3
 * text-only and gemma4's 65,536 output.
 */
const NAN_CLI_ALIGNMENT = {
  'deepseek-v4-flash': { contextWindow: 1_048_575, maxTokens: 32_768 },
  'glm5.3-flash': { maxTokens: 32_768 },
  'qwen3.8-flash': { maxTokens: 32_768 },
  'mimo-v2.6-flash': { maxTokens: 32_768 },  // audio is served but pi's modality set is text|image only
  gemma4: { maxTokens: 65_536 },
  'qwen3.6': { maxTokens: 65_536 },
  'glm5.3': { maxTokens: 32_768, input: ['text'] },
}

const OVERRIDES = {
  'glm5.3': {
    reasoningEfforts: { off: 'low', low: 'low', medium: 'medium', high: 'high', max: 'max' },
  },
  'glm5.3-flash': {
    reasoningEfforts: { off: 'minimal', minimal: 'minimal', low: 'low', medium: 'medium', high: 'high', max: 'max' },
  },
  'mimo-v2.6-flash': {
    reasoningEfforts: { off: 'none', low: 'low', medium: 'medium', high: 'high', max: 'max' },
  },
  'qwen3.8-max': {
    compat: { supportsDeveloperRole: false, supportsReasoningEffort: true, supportsUsageInStreaming: true, supportsFinishReason: true, maxTokensField: 'max_completion_tokens' },
  },
  'qwen3.8-flash': {
    compat: { supportsDeveloperRole: false, supportsReasoningEffort: true, supportsUsageInStreaming: true, supportsFinishReason: true, maxTokensField: 'max_completion_tokens' },
  },
}

/** Apply the overrides to a model list. */
export function applyModelOverrides(models) {
  return models.map(model => {
    const aligned = NAN_CLI_ALIGNMENT[model.id]
    const override = { ...(aligned ?? {}), ...(OVERRIDES[model.id] ?? {}) }
    if (Object.keys(override).length === 0) return model
    const next = { ...model, ...override }
    if (override.reasoningEfforts === null) delete next.reasoningEfforts
    return next
  })
}
