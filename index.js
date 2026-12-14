import { prefillProjection } from './projection.js'

export const name = 'prefill-performance'
export const inject = ['sessionProjections']

export async function apply(ctx) {
  // The registry owns replay, checkpoints and disposal on the plugin's fiber.
  await ctx.sessionProjections.register(prefillProjection)
}
