// These are the actual Annotator sources, compiled for headless use, not copies of its rules.
import { Session } from '../../annotate-app/src/lib/session.svelte'
import { withIsolatedStorage } from './annotator-storage'
import type { UserState } from '../../annotate-app/src/lib/types'
export { DATA, buildPlan, planSignature } from '../../annotate-app/src/lib/plan'
export { drawPartial, prepare } from '../../annotate-app/src/lib/render'
export function createSession(user: number, state?: UserState) {
  return withIsolatedStorage(state, () => new Session(user))
}
