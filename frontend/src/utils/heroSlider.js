import { useCallback, useEffect, useRef, useState } from 'react'
import { shouldPrefersReducedMotion } from './scrollReveal.js'

export const HERO_AUTOPLAY_INTERVAL_MS = 5000

/**
 * Wrap any candidate slide index safely into [0, total - 1].
 */
export function wrapSlideIndex(index, total) {
  const count = Number(total)
  if (!Number.isFinite(count) || count <= 0) return 0
  const intIndex = Math.trunc(index)
  return ((intIndex % count) + count) % count
}

/**
 * Advance the current slide index by delta (-1, +1, etc.) with wrap-around.
 */
export function resolveNextSlideIndex(currentIndex, delta, total) {
  return wrapSlideIndex(Math.trunc(currentIndex || 0) + Math.trunc(delta || 0), total)
}

/**
 * Determine whether automatic 5-second advancement must pause.
 */
export function shouldPauseAutoplay({
  slideCount = 0,
  isHovered = false,
  isFocusWithin = false,
  isDocumentHidden = false,
  prefersReducedMotion = false,
} = {}) {
  return (
    Number(slideCount) <= 1 ||
    Boolean(isHovered) ||
    Boolean(isFocusWithin) ||
    Boolean(isDocumentHidden) ||
    Boolean(prefersReducedMotion)
  )
}

/**
 * Shared accessible 5-second slider controller supporting wrap-around autoplay,
 * pause on hover/focus/tab-switch, touch swipe, keyboard navigation, and cleanup.
 */
export function useHeroSlider(slideCount, intervalMs = HERO_AUTOPLAY_INTERVAL_MS) {
  const safeCount = Math.max(0, Number(slideCount) || 0)
  const [activeIndex, setActiveIndex] = useState(0)
  const [interactionTick, setInteractionTick] = useState(0)
  const [isHovered, setIsHovered] = useState(false)
  const [isFocusWithin, setIsFocusWithin] = useState(false)
  const [isDocumentHidden, setIsDocumentHidden] = useState(
    () => typeof document !== 'undefined' && Boolean(document.hidden),
  )
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => shouldPrefersReducedMotion())

  const touchStartRef = useRef(null)
  const lastPointerDownAtRef = useRef(0)

  useEffect(() => {
    setActiveIndex((current) => (safeCount > 0 && current >= safeCount ? 0 : current))
  }, [safeCount])

  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const handleVisibilityChange = () => {
      setIsDocumentHidden(Boolean(document.hidden))
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const syncPreference = () => setPrefersReducedMotion(Boolean(media.matches))
    syncPreference()
    media.addEventListener?.('change', syncPreference)
    return () => media.removeEventListener?.('change', syncPreference)
  }, [])

  const isAutoplayPaused = shouldPauseAutoplay({
    slideCount: safeCount,
    isHovered,
    isFocusWithin,
    isDocumentHidden,
    prefersReducedMotion,
  })

  // Single timeout per active slide: cleared on unmount, pause, or manual interaction
  // so rapid actions reset the full 5-second cycle and never leak overlapping intervals.
  useEffect(() => {
    if (isAutoplayPaused) return undefined
    const timerId = window.setTimeout(() => {
      setActiveIndex((current) => resolveNextSlideIndex(current, 1, safeCount))
    }, intervalMs)
    return () => window.clearTimeout(timerId)
  }, [activeIndex, interactionTick, isAutoplayPaused, intervalMs, safeCount])

  const goTo = useCallback(
    (index) => {
      if (safeCount <= 0) return
      setActiveIndex(wrapSlideIndex(index, safeCount))
      setInteractionTick((tick) => tick + 1)
    },
    [safeCount],
  )

  const move = useCallback(
    (delta) => {
      if (safeCount <= 1) return
      setActiveIndex((current) => resolveNextSlideIndex(current, delta, safeCount))
      setInteractionTick((tick) => tick + 1)
    },
    [safeCount],
  )

  const handlePointerDown = useCallback(() => {
    lastPointerDownAtRef.current = Date.now()
    // Clear prior keyboard-focus pause when user switches to pointer/touch interaction
    setIsFocusWithin(false)
  }, [])

  const handlePointerEnter = useCallback((event) => {
    if (event?.pointerType === 'touch') return
    setIsHovered(true)
  }, [])

  const handlePointerLeave = useCallback((event) => {
    if (event?.pointerType === 'touch') return
    setIsHovered(false)
  }, [])

  const handleFocusCapture = useCallback(() => {
    // Pointer clicks focus the target button synchronously after pointerdown;
    // ignore pointer-induced focus so moving mouse away or swiping on mobile resumes 5s autoplay.
    if (Date.now() - lastPointerDownAtRef.current < 350) return
    setIsFocusWithin(true)
  }, [])

  const handleBlurCapture = useCallback((event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsFocusWithin(false)
    }
  }, [])

  const handleKeyDown = useCallback(
    (event) => {
      if (safeCount <= 1) return
      const tagName = event.target?.tagName
      if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') return
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        move(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        move(1)
      } else if (event.key === 'Home') {
        event.preventDefault()
        goTo(0)
      } else if (event.key === 'End') {
        event.preventDefault()
        goTo(safeCount - 1)
      }
    },
    [goTo, move, safeCount],
  )

  const handleTouchStart = useCallback((event) => {
    const touch = event.changedTouches?.[0]
    if (!touch) return
    lastPointerDownAtRef.current = Date.now()
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
  }, [])

  const handleTouchEnd = useCallback(
    (event) => {
      const start = touchStartRef.current
      touchStartRef.current = null
      const touch = event.changedTouches?.[0]
      if (!start || !touch) return
      const deltaX = touch.clientX - start.x
      const deltaY = touch.clientY - start.y
      if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY)) {
        move(deltaX < 0 ? 1 : -1)
      }
    },
    [move],
  )

  return {
    activeIndex: wrapSlideIndex(activeIndex, safeCount),
    isAutoplayPaused,
    isHovered,
    isFocusWithin,
    isDocumentHidden,
    prefersReducedMotion,
    goTo,
    move,
    containerProps: {
      onPointerDown: handlePointerDown,
      onPointerEnter: handlePointerEnter,
      onPointerLeave: handlePointerLeave,
      onFocusCapture: handleFocusCapture,
      onBlurCapture: handleBlurCapture,
      onKeyDown: handleKeyDown,
      onTouchStart: handleTouchStart,
      onTouchEnd: handleTouchEnd,
    },
  }
}
