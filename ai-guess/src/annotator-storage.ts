// Replaces only browser persistence in the headless bundle. Never touches human localStorage.
import type { UserState } from '../../annotate-app/src/lib/types'
import { AsyncLocalStorage } from 'node:async_hooks'
const storage = new AsyncLocalStorage<{ saved?: UserState }>()
function current() {
  const value = storage.getStore()
  if (!value) throw new Error('Headless Annotator storage must belong to a session.')
  return value
}
export function loadUser(user: number): UserState | null {
  const state = current().saved
  return state?.user === user ? structuredClone(state) : null
}
export function saveUser(state: UserState) {
  state.updatedAt = new Date().toISOString()
  current().saved = structuredClone(state)
}
export function withIsolatedStorage<T extends object>(state: UserState | undefined, factory: () => T): T {
  const context = { saved: state ? structuredClone(state) : undefined }
  const instance = storage.run(context, factory)
  return new Proxy(instance, {
    get(target, key) {
      const value = storage.run(context, () => Reflect.get(target, key, target))
      return typeof value === 'function' ? (...args: unknown[]) => storage.run(context, () => value.apply(target, args)) : value
    },
  })
}
