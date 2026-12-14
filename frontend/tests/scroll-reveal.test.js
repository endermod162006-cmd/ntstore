import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  computeStaggerStyle,
  evaluateIntersectionEntry,
  resolveInitialRevealPhase,
  revealGroupClass,
  shouldPrefersReducedMotion,
} from '../src/utils/scrollReveal.js'

test('reduced motion and missing IntersectionObserver reveal cards immediately without hiding content', () => {
  assert.equal(resolveInitialRevealPhase({ reducedMotion: true, supportsObserver: true }), 'visible')
  assert.equal(resolveInitialRevealPhase({ reducedMotion: false, supportsObserver: false }), 'visible')
  assert.equal(resolveInitialRevealPhase({ reducedMotion: false, supportsObserver: true }), 'hidden')

  assert.equal(shouldPrefersReducedMotion({ matchMedia: () => ({ matches: true }) }), true)
  assert.equal(shouldPrefersReducedMotion({ matchMedia: () => ({ matches: false }) }), false)
  assert.equal(shouldPrefersReducedMotion(undefined), false)
})

test('evaluateIntersectionEntry triggers entering in viewport, visible above viewport, and stays pending below fold', () => {
  assert.equal(evaluateIntersectionEntry({ isIntersecting: true, boundingClientRect: { top: 420, bottom: 700 } }, 800), 'entering')
  assert.equal(evaluateIntersectionEntry({ isIntersecting: false, boundingClientRect: { top: -320, bottom: -10 } }, 800), 'visible')
  assert.equal(evaluateIntersectionEntry({ isIntersecting: false, boundingClientRect: { top: 900, bottom: 1200 } }, 800), null)
})

test('computeStaggerStyle and revealGroupClass produce capped sequential timing and phase classes', () => {
  assert.deepEqual(computeStaggerStyle(0, 6), { '--reveal-index': '0' })
  assert.deepEqual(computeStaggerStyle(3, 6), { '--reveal-index': '3' })
  assert.deepEqual(computeStaggerStyle(14, 6), { '--reveal-index': '6' })
  assert.deepEqual(computeStaggerStyle(-2, 6), { '--reveal-index': '0' })

  assert.equal(revealGroupClass('hidden'), 'reveal-group is-pending')
  assert.equal(revealGroupClass('entering'), 'reveal-group is-entering')
  assert.equal(revealGroupClass('visible'), 'reveal-group is-visible')
})

test('storefront stylesheet restricts reveal motion to transform/opacity and protects reduced-motion users', () => {
  const css = fs.readFileSync(path.resolve('src/styles/app.css'), 'utf8')
  assert.match(css, /@keyframes reveal-rise-settle/)
  assert.match(css, /\.reveal-group\.is-pending \.reveal-card/)
  assert.match(css, /\.reveal-group\.is-entering \.reveal-card/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.reveal-group \.reveal-card[\s\S]*?opacity:\s*1 !important/)
  assert.match(css, /@media \(max-width:\s*700px\)[\s\S]*?--reveal-distance:/)
})
