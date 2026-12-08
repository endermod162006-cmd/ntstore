import { LOGO_POSITIONS } from '../config/shops.js'

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Build a crisp vector shop watermark positioned cleanly at one of the four image corners.
 */
export function buildWatermarkOverlay({ width, height, shopConfig, position = 'bottom-right' }) {
  const safePosition = LOGO_POSITIONS[position] ? position : shopConfig?.defaultLogoPosition || 'bottom-right'
  const label = escapeXml(shopConfig?.logoText || 'Tclothes')
  const accentColor = shopConfig?.accentColor || '#0F9D7A'
  const badgeBg = shopConfig?.badgeBgColor || '#FFFFFF'
  const badgeBorder = shopConfig?.badgeBorderColor || '#CFE4DA'
  const textColor = shopConfig?.textColor || '#16352C'

  const minSide = Math.min(width, height)
  const scale = Math.max(0.75, Math.min(1.85, minSide / 720))
  const fontSize = Math.round(16 * scale)
  const padX = Math.round(14 * scale)
  const dotRadius = Math.round(4.5 * scale)
  const dotGap = Math.round(8 * scale)
  const estimatedTextWidth = Math.round(label.length * fontSize * 0.62)
  const badgeWidth = padX * 2 + dotRadius * 2 + dotGap + estimatedTextWidth
  const badgeHeight = Math.round(fontSize * 2.05)
  const margin = Math.max(12, Math.round(minSide * 0.032))
  const radius = Math.round(badgeHeight / 2)

  let left = margin
  let top = margin
  if (safePosition === 'top-right') {
    left = Math.max(margin, width - badgeWidth - margin)
    top = margin
  } else if (safePosition === 'bottom-left') {
    left = margin
    top = Math.max(margin, height - badgeHeight - margin)
  } else if (safePosition === 'bottom-right') {
    left = Math.max(margin, width - badgeWidth - margin)
    top = Math.max(margin, height - badgeHeight - margin)
  }

  const dotCx = padX + dotRadius
  const dotCy = Math.round(badgeHeight / 2)
  const textX = padX + dotRadius * 2 + dotGap
  const textY = Math.round(badgeHeight / 2 + fontSize * 0.34)

  const svg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${badgeWidth}" height="${badgeHeight}" viewBox="0 0 ${badgeWidth} ${badgeHeight}">
      <rect
        x="1"
        y="1"
        width="${badgeWidth - 2}"
        height="${badgeHeight - 2}"
        rx="${radius}"
        fill="${badgeBg}"
        fill-opacity="0.9"
        stroke="${badgeBorder}"
        stroke-width="1.5"
      />
      <circle cx="${dotCx}" cy="${dotCy}" r="${dotRadius}" fill="${accentColor}" />
      <text
        x="${textX}"
        y="${textY}"
        font-family="Manrope, 'Segoe UI', Arial, sans-serif"
        font-size="${fontSize}"
        font-weight="800"
        letter-spacing="-0.2"
        fill="${textColor}"
      >${label}</text>
    </svg>
  `.trim())

  return { input: svg, left: Math.round(left), top: Math.round(top), position: safePosition }
}
