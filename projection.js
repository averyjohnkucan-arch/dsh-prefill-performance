import { assistantStreamFirstTokenTime, lastAssistantStreamChunk } from '@deepseek-ai/dsh-llm'
import { z } from 'zod'

const count = z.number().int().nonnegative()
const stateSchema = z.strictObject({
  tokens: count,
  milliseconds: count,
  open: z.strictObject({ turn: count, step: count, start: count.nullable() }).nullable(),
}).refine(s => (s.tokens === 0) === (s.milliseconds === 0))

const isCount = n => Number.isSafeInteger(n) && n >= 0

// DSH reports disjoint prompt buckets. A cache write is new computation.
// A cache read is already excluded from inputTokens.
function newTokens(usage) {
  if (!isCount(usage?.inputTokens)) return 0
  const { inputTokens, cacheWriteTokens = 0, cacheReadTokens = 0 } = usage
  if (!isCount(cacheWriteTokens) || !isCount(cacheReadTokens)) return 0
  const fresh = inputTokens + cacheWriteTokens
  return isCount(fresh) ? fresh : 0
}

function sample(event, start) {
  const { stream, interrupted } = event.data
  if (start === null || interrupted || !Array.isArray(stream)) return
  // The public readers assume valid compact records. A damaged historical
  // stream must not prevent the rest of the session from opening.
  let tokens, first
  try {
    tokens = newTokens(event.data.usage ?? lastAssistantStreamChunk(stream, 'usage')?.usage)
    if (!tokens) return
    first = assistantStreamFirstTokenTime(stream)
  } catch (error) {
    if (error instanceof TypeError) return
    throw error
  }
  if (!isCount(first) || first <= start || !isCount(event.time) || first > event.time) return
  return { tokens, milliseconds: first - start }
}

function fold(state, event) {
  const { open } = state
  if (event.type === 'step/start') {
    const { turn, step } = event.data
    if (!isCount(turn) || !isCount(step) || !isCount(event.time)) return { ...state, open: null }
    return { ...state, open: { turn, step, start: event.time } }
  }
  if (!open || event.data?.turn !== open.turn) return state
  if (event.type === 'turn/end') return { ...state, open: null }
  if (event.data.step !== open.step) return state

  switch (event.type) {
    case 'assistant/attempt':
    case 'llm/retry':
      // This attempt failed. Only an explicit retry start can restart its clock.
      if (open.start === null) return state
      return { ...state, open: { ...open, start: null } }
    case 'llm/retry-started':
      return { ...state, open: { ...open, start: isCount(event.time) ? event.time : null } }
    case 'step/end':
      return { ...state, open: null }
    case 'assistant/message': {
      const result = sample(event, open.start)
      const closed = { ...state, open: null }
      if (!result) return closed
      const tokens = state.tokens + result.tokens
      const milliseconds = state.milliseconds + result.milliseconds
      if (!isCount(tokens) || !isCount(milliseconds)) return closed
      return { tokens, milliseconds, open: null }
    }
    default:
      return state
  }
}

export const prefillProjection = {
  key: 'prefillPerformance',
  stateVersion: 1,
  stateSchema,
  init: () => ({ tokens: 0, milliseconds: 0, open: null }),
  apply: fold,
  wire: {
    // Only one scalar crosses to the browser. A boundary alone never changes it.
    viewSchema: z.number().positive().nullable(),
    view: ({ tokens, milliseconds }) => milliseconds ? tokens * 1000 / milliseconds : null,
    summary: false,
  },
}
