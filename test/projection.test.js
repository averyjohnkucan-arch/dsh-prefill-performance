import test from 'node:test'
import assert from 'node:assert/strict'
import { AssistantStreamAccumulator } from '@deepseek-ai/dsh-llm'
import { prefillProjection as projection } from '../projection.js'
import * as plugin from '../index.js'

const { init, apply, wire, stateSchema } = projection
const event = (type, time, data = {}) => ({ type, time, data: { turn: 1, step: 1, ...data } })
const start = event('step/start', 1000)
const text = time => ({ type: 'text-chunks', index: 0, time0: time, texts: ['OK'], dt: [] })
const complete = (input, first, extra = {}) => event('assistant/message', first + 300, {
  usage: { inputTokens: input, outputTokens: 30 },
  stream: [text(first)],
  ...extra,
})
const fold = (...events) => events.reduce(apply, init())
const rate = (...events) => wire.viewSchema.parse(wire.view(fold(...events)))

test('registration is awaited and the session summary stays small', async () => {
  let registered
  const value = await plugin.apply({ sessionProjections: {
    async register(definition) { await Promise.resolve(); registered = definition; return {} },
  } })
  assert.equal(value, undefined)
  assert.equal(registered, projection)
  assert.equal(registered.wire.summary, false)
  assert.equal(rate(), null)
  assert.equal(rate(start), null)
})

test('new input + cache writes, never cache reads, output or reasoning', () => {
  const usage = { inputTokens: 1200, cacheReadTokens: 30000, cacheWriteTokens: 50,
    outputTokens: 41, reasoningTokens: 25, totalTokens: 31291 }
  assert.equal(rate(start, complete(0, 1500, { usage })), 2500)
  assert.equal(rate(start, complete(0, 1500, { usage: { inputTokens: 0, cacheWriteTokens: 40 } })), 80)
  assert.equal(rate(start, complete(50, 1100)), 500)
})

test('sums paired tokens and intervals instead of averaging rates or unrelated totals', () => {
  const events = [
    start, complete(1200, 3000), event('step/end', 3300),
    event('step/start', 6000, { step: 2 }), complete(300, 7000, { step: 2 }),
    event('step/start', 8000, { step: 3 }), complete(0, 12000, { step: 3, usage: { inputTokens: 0, cacheReadTokens: 9000 } }),
    event('step/start', 13000, { step: 4 }), complete(9000, 14000, { step: 4, stream: [] }),
    event('step/start', 16000, { step: 5 }), complete(0, 20000, { step: 5, usage: undefined }),
  ]
  assert.deepEqual(fold(...events), { tokens: 1500, milliseconds: 3000, open: null })
  assert.equal(rate(...events), 500)
})

test('uses the Harness first-token rule including empty fragments, reasoning and tools', () => {
  const stream = [
    { type: 'chunk', time: 1001, chunk: { type: 'block-start', index: 0 } },
    { type: 'reasoning-chunks', index: 0, time0: 1050, texts: ['', '', 'A'], dt: [50, 100] },
    text(1300),
  ]
  assert.equal(rate(start, complete(200, 1400, { stream })), 1000)
  const tool = { type: 'tool-call-chunks', time0: 1100, index: 0, id: 'x', args: [''], dt: [], name: 'read' }
  assert.equal(rate(start, complete(200, 1200, { stream: [tool] })), 2000)
  const raw = { type: 'chunk', time: 1250, chunk: { type: 'text-delta', index: 0, text: 'X' } }
  assert.equal(rate(start, complete(25, 1300, { stream: [raw] })), 100)
})

test('accepts the final embedded usage sample and prefers explicit settled usage', () => {
  const chunk = n => ({ type: 'chunk', time: 1400, chunk: { type: 'usage', usage: { inputTokens: n, outputTokens: 1 } } })
  const stream = [text(1250), chunk(10), chunk(100)]
  assert.equal(rate(start, complete(0, 1300, { stream, usage: undefined })), 400)
  assert.equal(rate(start, complete(200, 1300, { stream })), 800)
})

test('retry excludes the failed attempt and wait time', () => {
  const failed = event('assistant/attempt', 1300, { stream: [text(1100)] })
  const waiting = event('llm/retry', 1320)
  const retry = event('llm/retry-started', 5000)
  assert.equal(rate(start, failed, waiting, retry, complete(100, 5250)), 400)
  assert.equal(rate(start, failed, waiting, complete(100, 5250)), null)
})

test('invalid input, fully cached requests and interruptions do not create a sample', () => {
  for (const usage of [undefined, null, {}, { inputTokens: 0, cacheReadTokens: 15000 },
    { inputTokens: -1 }, { inputTokens: 1.5 }, { inputTokens: Infinity }, { inputTokens: '500' },
    { inputTokens: Number.MAX_SAFE_INTEGER, cacheWriteTokens: 3 },
    { inputTokens: 120, cacheWriteTokens: -1 }, { inputTokens: 120, cacheReadTokens: NaN }]) {
    assert.equal(rate(start, complete(10, 1100, { usage })), null)
  }
  assert.equal(rate(start, complete(10, 1100, { interrupted: true })), null)
})

test('missing, malformed, zero, negative and post-completion timings do not change totals', () => {
  for (const stream of [undefined, [], [{}], [null], [text(1000)], [text(10)], [text(9000)], [text(NaN)]]) {
    assert.equal(rate(start, complete(500, 1100, { stream })), null)
  }
})

test('matches turn and step, closes once, clears cancelled boundaries', () => {
  const open = fold(start)
  const completeOnce = complete(100, 1100)
  for (const ignored of [event('tool/result', 1030), complete(20, 1050, { step: 2 }),
    complete(5000, 1010, { turn: 2 }), event('step/end', 1060, { step: 2 })]) {
    assert.equal(apply(open, ignored), open)
  }
  const settled = apply(open, completeOnce)
  assert.equal(apply(settled, completeOnce), settled)
  assert.equal(rate(start, event('step/end', 1060), completeOnce), null)
  assert.equal(rate(start, event('turn/end', 1060), completeOnce), null)
  assert.equal(rate(completeOnce), null)
})

test('checkpoint, resume and full replay produce the same rate', () => {
  const first = [start, complete(300, 1500), event('step/start', 3000, { turn: 2 })]
  const resume = stateSchema.parse(JSON.parse(JSON.stringify(fold(...first))))
  const last = complete(200, 4500, { turn: 2 })
  assert.deepEqual(apply(resume, last), fold(...first, last))
  assert.equal(wire.view(apply(resume, last)), 250)
  assert.throws(() => stateSchema.parse({ ...resume, milliseconds: 0 }))
  assert.throws(() => stateSchema.parse({ ...resume, tokens: -1 }))
})

test('works with the actual Harness stream accumulator', () => {
  const attempt = new AssistantStreamAccumulator()
  for (const [time, fragment] of [[1001, ''], [1005, ''], [1200, 'OK']]) {
    attempt.push({ time, chunk: { type: 'text-delta', index: 0, text: fragment } })
  }
  assert.equal(rate(start, complete(70, 1350, { stream: attempt.snapshot() })), 350)
})
