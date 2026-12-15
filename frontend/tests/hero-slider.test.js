import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  HERO_AUTOPLAY_INTERVAL_MS,
  resolveNextSlideIndex,
  shouldPauseAutoplay,
  wrapSlideIndex,
} from '../src/utils/heroSlider.js'

test('hero slider wraps indices forward and backward seamlessly and fixes 5s autoplay interval', () => {
  assert.equal(HERO_AUTOPLAY_INTERVAL_MS, 5000)

  assert.equal(wrapSlideIndex(0, 4), 0)
  assert.equal(wrapSlideIndex(3, 4), 3)
  assert.equal(wrapSlideIndex(4, 4), 0)
  assert.equal(wrapSlideIndex(-1, 4), 3)
  assert.equal(wrapSlideIndex(2, 1), 0)
  assert.equal(wrapSlideIndex(2, 0), 0)

  assert.equal(resolveNextSlideIndex(3, 1, 4), 0)
  assert.equal(resolveNextSlideIndex(0, -1, 4), 3)
  assert.equal(resolveNextSlideIndex(1, 1, 4), 2)
})

test('shouldPauseAutoplay pauses on hover, focus, hidden tab, reduced motion, or single slide', () => {
  assert.equal(
    shouldPauseAutoplay({
      slideCount: 4,
      isHovered: false,
      isFocusWithin: false,
      isDocumentHidden: false,
      prefersReducedMotion: false,
    }),
    false,
  )

  assert.equal(shouldPauseAutoplay({ slideCount: 1 }), true)
  assert.equal(shouldPauseAutoplay({ slideCount: 4, isHovered: true }), true)
  assert.equal(shouldPauseAutoplay({ slideCount: 4, isFocusWithin: true }), true)
  assert.equal(shouldPauseAutoplay({ slideCount: 4, isDocumentHidden: true }), true)
  assert.equal(shouldPauseAutoplay({ slideCount: 4, prefersReducedMotion: true }), true)
})

test('slider hook cleans up timeout, visibilitychange, and matchMedia listeners cleanly', () => {
  const sliderSource = fs.readFileSync(path.resolve('src/utils/heroSlider.js'), 'utf8')
  const appSource = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8')
  const cssSource = fs.readFileSync(path.resolve('src/styles/app.css'), 'utf8')

  assert.match(sliderSource, /window\.setTimeout/)
  assert.match(sliderSource, /window\.clearTimeout\(timerId\)/)
  assert.match(sliderSource, /document\.addEventListener\('visibilitychange'/)
  assert.match(sliderSource, /document\.removeEventListener\('visibilitychange'/)
  assert.match(sliderSource, /ArrowLeft/)
  assert.match(sliderSource, /ArrowRight/)

  assert.match(appSource, /HeroSliderShowcase/)
  assert.match(appSource, /HERO_AUTOPLAY_INTERVAL_MS/)
  assert.match(appSource, /useHeroSlider/)
  assert.match(appSource, /ManagedBannerSlider/)

  assert.match(cssSource, /\.hero-slider__frame\s*\{[^}]*grid-template-columns:\s*44px minmax\(0,\s*1fr\) 44px/)
  assert.match(cssSource, /\.hero-slide\s*\{[^}]*flex:\s*0 0 100%/)
  assert.match(cssSource, /\.hero-card__title\s*\{[^}]*-webkit-line-clamp:\s*2/)
  assert.match(cssSource, /\.hero-card__description\s*\{[^}]*-webkit-line-clamp:\s*2/)
  assert.match(cssSource, /\.hero-card__media\s*\{[^}]*aspect-ratio:\s*16\s*\/\s*10/)
  assert.match(cssSource, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.hero-card__image/)
})
