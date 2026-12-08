import sharp from 'sharp'
import { BACKGROUND_PRESETS } from '../config/shops.js'

/**
 * Render an e-commerce or minimal-studio backdrop with a subtle ground shadow
 * aligned under the extracted product silhouette.
 */
export function buildBackdropSvg({ width, height, presetId, bounds }) {
  const preset = BACKGROUND_PRESETS[presetId] || BACKGROUND_PRESETS.white
  const subjectWidth = Math.max(width * 0.35, (bounds?.maxX ?? width * 0.8) - (bounds?.minX ?? width * 0.2))
  const centerX = bounds ? Math.round((bounds.minX + bounds.maxX) / 2) : Math.round(width / 2)
  const floorY = bounds
    ? Math.min(height - 14, Math.round(bounds.maxY + height * 0.015))
    : Math.round(height * 0.86)
  const shadowRx = Math.round(subjectWidth * 0.42)
  const shadowRy = Math.max(10, Math.round(height * 0.028))

  const backdropLayer = preset.isGradient
    ? `
      <rect width="${width}" height="${height}" fill="url(#studio-wall)" />
      <ellipse cx="${Math.round(width * 0.5)}" cy="${Math.round(height * 0.36)}" rx="${Math.round(width * 0.62)}" ry="${Math.round(height * 0.44)}" fill="url(#studio-spotlight)" />
      <rect y="${Math.round(height * 0.72)}" width="${width}" height="${Math.ceil(height * 0.28)}" fill="url(#studio-floor)" />
    `
    : `
      <rect width="${width}" height="${height}" fill="${preset.baseColor}" />
      <ellipse cx="${Math.round(width * 0.5)}" cy="${Math.round(height * 0.4)}" rx="${Math.round(width * 0.55)}" ry="${Math.round(height * 0.42)}" fill="url(#studio-spotlight)" />
    `

  return Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="studio-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FAFDFC" />
          <stop offset="72%" stop-color="${preset.baseColor}" />
          <stop offset="100%" stop-color="${preset.floorColor}" />
        </linearGradient>
        <linearGradient id="studio-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${preset.baseColor}" stop-opacity="0" />
          <stop offset="100%" stop-color="${preset.floorColor}" stop-opacity="0.95" />
        </linearGradient>
        <radialGradient id="studio-spotlight" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${preset.glowColor}" stop-opacity="0.72" />
          <stop offset="100%" stop-color="${preset.glowColor}" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="contact-shadow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${preset.shadowColor}" stop-opacity="${preset.shadowOpacity}" />
          <stop offset="65%" stop-color="${preset.shadowColor}" stop-opacity="${(preset.shadowOpacity * 0.35).toFixed(3)}" />
          <stop offset="100%" stop-color="${preset.shadowColor}" stop-opacity="0" />
        </radialGradient>
      </defs>
      ${backdropLayer}
      <ellipse cx="${centerX}" cy="${floorY}" rx="${shadowRx}" ry="${shadowRy}" fill="url(#contact-shadow)" />
    </svg>
  `.trim())
}

/**
 * Composite foreground RGBA product buffer over generated backdrop SVG.
 */
export async function applyNewBackground({ foregroundRawBuffer, width, height, presetId, bounds }) {
  const backdropSvg = buildBackdropSvg({ width, height, presetId, bounds })
  const foregroundPng = await sharp(foregroundRawBuffer, {
    raw: { width, height, channels: 4 },
  })
    .png()
    .toBuffer()

  return sharp(backdropSvg)
    .composite([{ input: foregroundPng, top: 0, left: 0 }])
}
