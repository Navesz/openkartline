import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/** How long the button says "Copied", in milliseconds. */
const COPIED_MS = 2500

/**
 * Copying a text, and what came of it. Where the browser refuses, `fallback`
 * goes on a field holding the text, which is then selected, ready to be copied
 * by hand.
 */
export function useCopy(text: string) {
  const [outcome, setOutcome] = useState<{ text: string; copied: boolean } | null>(null)
  const fallback = useRef<HTMLTextAreaElement>(null)
  // What was copied, or refused, is one particular text. The next starts over.
  const shown = outcome?.text === text ? outcome : null

  // In the commit that brings the field in. A passive effect runs some time after
  // it, with the field there and the keyboard still somewhere else.
  useLayoutEffect(() => {
    if (!shown || shown.copied) return
    fallback.current?.focus()
    fallback.current?.select()
  }, [shown])

  useEffect(() => {
    if (!shown?.copied) return
    const timer = window.setTimeout(() => setOutcome(null), COPIED_MS)
    return () => window.clearTimeout(timer)
  }, [shown])

  const copy = async () => {
    try {
      // Absent outside a secure context, which throws here like a refusal does.
      await navigator.clipboard.writeText(text)
      setOutcome({ text, copied: true })
    } catch {
      setOutcome({ text, copied: false })
    }
  }

  return { state: shown ? (shown.copied ? ('copied' as const) : ('refused' as const)) : null, copy, fallback }
}
