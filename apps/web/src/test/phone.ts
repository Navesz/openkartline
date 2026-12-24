import { vi } from 'vitest'
import { PHONE } from '../hooks/usePhone'

/** Lays the page out for a phone, or as the function returned says, until stubs are undone. */
export function stubPhone(phone = true) {
  let matches = phone
  const listeners = new Set<() => void>()
  vi.stubGlobal('matchMedia', (query: string) => {
    if (query !== PHONE) throw new Error(`unexpected media query: ${query}`)
    return {
      get matches() {
        return matches
      },
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    }
  })
  return (next: boolean) => {
    matches = next
    listeners.forEach((listener) => listener())
  }
}
