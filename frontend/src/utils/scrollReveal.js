import { useEffect, useRef, useState } from 'react'

/**
 * Determine whether the current environment requests reduced motion.
 */
export function shouldPrefersReducedMotion(win = typeof window !== 'undefined' ? window : undefined) {
  try {
    return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
  } catch {
    return false
  }
}

/**
 * Resolve initial reveal phase without hiding content when reduced motion is active
 * or IntersectionObserver is unavailable.
 */
export function resolveInitialRevealPhase({
  reducedMotion = shouldPrefersReducedMotion(),
  supportsObserver = typeof IntersectionObserver !== 'undefined',
} = {}) {
  return reducedMotion || !supportsObserver ? 'visible' : 'hidden'
}

/**
 * Evaluate an IntersectionObserverEntry once:
 * - intersecting elements animate into view ('entering')
 * - elements already above the viewport (e.g. reload mid-page) settle immediately ('visible')
 * - elements still below the fold stay deferred (null)
 */
export function evaluateIntersectionEntry(entry, viewportHeight = 0) {
  if (!entry) return null
  if (entry.isIntersecting) return 'entering'
  const rect = entry.boundingClientRect
  if (rect && (rect.bottom <= 0 || (viewportHeight > 0 && rect.top < 0))) {
    return 'visible'
  }
  return null
}

/**
 * Compute capped CSS stagger custom property for sequential group reveal.
 */
export function computeStaggerStyle(index, maxSteps = 6) {
  const safeIndex = Number.isFinite(Number(index)) ? Math.max(0, Math.floor(Number(index))) : 0
  const capped = Math.min(safeIndex, Math.max(0, maxSteps))
  return { '--reveal-index': String(capped) }
}

/**
 * Map reveal phase to container modifier class names.
 */
export function revealGroupClass(phase) {
  if (phase === 'hidden') return 'reveal-group is-pending'
  if (phase === 'entering') return 'reveal-group is-entering'
  return 'reveal-group is-visible'
}

/**
 * One-shot IntersectionObserver hook for smooth GPU-composited scroll reveals.
 * Transitions monotonically: hidden -> entering -> visible, never replaying on scroll back.
 */
export function useRevealOnce({
  enabled = true,
  threshold = 0.04,
  rootMargin = '0px 0px -24px 0px',
  settleMs = 1050,
} = {}) {
  const ref = useRef(null)
  const [phase, setPhase] = useState(() => resolveInitialRevealPhase())

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => {
      if (media.matches) setPhase('visible')
    }
    if (media.matches) {
      setPhase('visible')
      return undefined
    }
    media.addEventListener?.('change', onChange)
    return () => media.removeEventListener?.('change', onChange)
  }, [])

  useEffect(() => {
    if (!enabled || phase !== 'hidden') return undefined
    const node = ref.current
    if (!node) return undefined
    if (shouldPrefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setPhase('visible')
      return undefined
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const nextPhase = evaluateIntersectionEntry(
            entry,
            typeof window !== 'undefined' ? window.innerHeight : 0,
          )
          if (nextPhase) {
            setPhase(nextPhase)
            observer.disconnect()
            break
          }
        }
      },
      { threshold, rootMargin },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [enabled, phase, rootMargin, threshold])

  useEffect(() => {
    if (phase !== 'entering') return undefined
    const timer = window.setTimeout(() => {
      setPhase((current) => (current === 'entering' ? 'visible' : current))
    }, settleMs)
    return () => window.clearTimeout(timer)
  }, [phase, settleMs])

  return { ref, phase, className: revealGroupClass(phase) }
}
