import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { loadCircuits } from '../domain/presets'

afterEach(cleanup)

// The circuits come over the network a moment after the app does. The tests
// start with them here; `circuitsOnTheWay.test.tsx` is about the moment before.
await loadCircuits()

// The app writes the circuit on screen into the address and opens the one it
// finds there, so a test that picks a circuit would choose what the next one
// starts on.
afterEach(() => window.history.replaceState(null, '', '/'))
// Nor may the lap one test ended on be what the next one is left with.
afterEach(() => window.sessionStorage.clear())

Object.defineProperty(URL, 'createObjectURL', { value: () => 'blob:openkartline-test', configurable: true })
Object.defineProperty(URL, 'revokeObjectURL', { value: () => undefined, configurable: true })

// jsdom's File has no `text()`, so every import path -- which starts with
// `await file.text()` -- fails with "file.text is not a function" before the
// code under test runs. Reading the blob is the behaviour the browser
// provides; supplying it here tests the app rather than the environment.
if (typeof File !== 'undefined' && typeof File.prototype.text !== 'function') {
  Object.defineProperty(File.prototype, 'text', {
    configurable: true,
    value(this: File) {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsText(this)
      })
    },
  })
}
