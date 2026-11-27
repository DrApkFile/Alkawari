# LLM providers (free tiers)

Researched: 2026-11-26
Sources: Groq docs (console.groq.com/docs/structured-outputs, models), Groq community
threads, OpenRouter limits docs and secondary comparisons (Sept–Nov 2026). The
**console limits page of the actual account is authoritative**; re-check it.

## Groq: planner (primary)
- Model: `openai/gpt-oss-120b`. Free plan limits published for it: 30 RPM, 1,000
  RPD, **8,000 TPM**, 200,000 TPD. Limits are per organisation and per model; extra
  keys do not raise them. Exceeding returns HTTP 429 until reset.
- 8K tokens/minute is the binding limit: keep system prompt + block catalogue
  under ~1,500 tokens so a request is ~2–2.5K tokens ⇒ ~3 plans/minute.
- Structured outputs: request with
  `response_format: { type: "json_schema", json_schema: { name, strict: true, schema } }`.
  Groq docs list gpt-oss-120b for strict mode, **but community reports (2025–2026)
  say strict mode is sometimes ignored or returns 400 `json_validate_failed`.**
  Therefore: always parse the reply as `unknown` and validate with our own strict
  schema; on any failure return the named refusal `MODEL_OUTPUT_INVALID`. Never
  regex-repair. Spike S8.
- Schema constraints: keep the schema flat, `additionalProperties: false`
  everywhere, enums for every closed set. Some JSON-schema features are rejected by
  Groq; test the exact schema in S8.

### Checked 2026-11-27 against the docs and the live API
Sources read: https://console.groq.com/docs/structured-outputs ,
https://console.groq.com/docs/model/openai/gpt-oss-120b ,
https://console.groq.com/docs/rate-limits ,
https://console.groq.com/docs/api-reference#chat-create (the pages show no date).
- The docs list `openai/gpt-oss-120b` under "support `strict: true`, which uses
  constrained decoding". Strict mode requires every property in `required` and
  `additionalProperties: false` on every object. Streaming and tool use can't be
  combined with structured outputs.
- **Live: the top-level schema must be `type: "object"`.** A root `anyOf` returned
  400 "schema must have type 'object' and not have 'oneOf'/'anyOf'/'enum'/'not' at
  the top level". `anyOf` nested under a property works. So our schema is
  `{ answer: plan | refusal }` (DECISIONS D22).
- **Live: strict mode worked.** 15 of 15 calls with the envelope schema returned
  schema-valid JSON with `finish_reason: stop`, at `temperature: 0`,
  `reasoning_effort: "low"` and `include_reasoning: false`. Each request was about
  1,367–1,453 prompt + 61–229 completion tokens (about 1.4–1.7K in total, under the
  2.5K budgeted above), with latency of 0.9–6.2 s. No 429 was seen.
- On a 429 the response carries `retry-after` (seconds). `x-ratelimit-reset-tokens`
  and `x-ratelimit-reset-requests` use a duration format such as `7.66s`.
- `reasoning_effort` for gpt-oss accepts `low | medium | high` (default medium).
  `include_reasoning: false` leaves the reasoning out of the response.
- The `usage` fields are `prompt_tokens`, `completion_tokens`, `total_tokens`.

## OpenRouter: challenger
- Models whose ID ends in `:free`: $0 per token, 20 requests/minute, **50
  requests/day** on an account that has never bought ≥$10 credits. Failed attempts
  count toward the daily limit. Daily counter is readable at
  `GET https://openrouter.ai/api/v1/key` (`free_model_daily_requests`).
- Free models rotate out with little notice. Pick one on run day, record the exact
  model ID and date in the run file, never silently swap.
- Budget: the challenger run must fit in 50 requests/day ⇒ benchmark ≤ 45 prompts
  per run, or split over two UTC days with the split recorded.

## Rules for our use (copy into CLAUDE.md)
- API keys live server-side only (planner endpoint). Never in the browser bundle.
- Startup validation: missing `GROQ_API_KEY` ⇒ the server refuses to start.
- On 429: return `PLANNER_BUSY` with `retryAfterSeconds` from headers; the UI shows
  a countdown. No fallback to another model during a user request (that would make
  results irreproducible); the challenger is used only in evaluation runs.
- Temperature 0 for evaluation runs; record model ID, provider, date and prompt hash
  per call. As built: one JSON record per call in `evidence/planner-calls/` (D24).
