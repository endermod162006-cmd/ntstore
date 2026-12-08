/**
 * Multi-shop image processing configuration and preset registry.
 * Adding a new shop only requires registering a shop entry or loading tenant config from DB.
 */

export const BACKGROUND_PRESETS = Object.freeze({
  white: {
    id: 'white',
    label: 'Trắng',
    description: 'Nền trắng sáng chuẩn thương mại điện tử',
    swatch: '#FFFFFF',
    baseColor: '#FFFFFF',
    glowColor: '#FFFFFF',
    floorColor: '#F5F7F6',
    shadowColor: '#16352C',
    shadowOpacity: 0.12,
    isGradient: false,
  },
  'light-gray': {
    id: 'light-gray',
    label: 'Xám nhạt',
    description: 'Nền xám trung tính làm nổi bật tông vải sáng',
    swatch: '#EEF1F4',
    baseColor: '#EEF1F4',
    glowColor: '#F8FAFC',
    floorColor: '#E3E8ED',
    shadowColor: '#1D2939',
    shadowOpacity: 0.14,
    isGradient: false,
  },
  beige: {
    id: 'beige',
    label: 'Be',
    description: 'Nền be ấm dịu phù hợp lookbook thời trang',
    swatch: '#F4EDE2',
    baseColor: '#F4EDE2',
    glowColor: '#FBF7F0',
    floorColor: '#EAE0D0',
    shadowColor: '#3E3224',
    shadowOpacity: 0.14,
    isGradient: false,
  },
  'minimal-studio': {
    id: 'minimal-studio',
    label: 'Studio tối giản',
    description: 'Ánh sáng studio mềm kèm mặt sàn tối giản',
    swatch: 'linear-gradient(180deg, #F9FBFA 0%, #E6ECE9 100%)',
    baseColor: '#F4F7F5',
    glowColor: '#FFFFFF',
    floorColor: '#E3EBE7',
    shadowColor: '#16352C',
    shadowOpacity: 0.18,
    isGradient: true,
  },
})

export const LOGO_POSITIONS = Object.freeze({
  'top-left': { id: 'top-left', label: 'Trên trái' },
  'top-right': { id: 'top-right', label: 'Trên phải' },
  'bottom-left': { id: 'bottom-left', label: 'Dưới trái' },
  'bottom-right': { id: 'bottom-right', label: 'Dưới phải' },
})

const DEFAULT_SHOP_CONFIG = Object.freeze({
  shopId: 'tclothes',
  aliases: ['default', 't-clothes'],
  shopName: 'T-clothes',
  logoText: 'Tclothes',
  accentColor: '#0F9D7A',
  badgeBgColor: '#FFFFFF',
  badgeBorderColor: '#CFE4DA',
  textColor: '#16352C',
  defaultBackgroundPreset: 'white',
  defaultLogoPosition: 'bottom-right',
  allowedBackgroundPresets: Object.keys(BACKGROUND_PRESETS),
  backgroundProvider: 'edge-aware-flood',
  blurThreshold: 45,
  minSharpSidePx: 360,
  maxUploadBytes: 12 * 1024 * 1024,
  maxOutputDimension: 1600,
})

const shopRegistry = new Map()

function indexShop(config) {
  const normalized = {
    ...DEFAULT_SHOP_CONFIG,
    ...config,
    shopId: String(config.shopId || DEFAULT_SHOP_CONFIG.shopId).trim().toLowerCase(),
    aliases: Array.isArray(config.aliases)
      ? config.aliases.map((item) => String(item).trim().toLowerCase()).filter(Boolean)
      : [],
    allowedBackgroundPresets: Array.isArray(config.allowedBackgroundPresets) && config.allowedBackgroundPresets.length > 0
      ? config.allowedBackgroundPresets.filter((preset) => Boolean(BACKGROUND_PRESETS[preset]))
      : Object.keys(BACKGROUND_PRESETS),
  }
  shopRegistry.set(normalized.shopId, normalized)
  for (const alias of normalized.aliases) {
    shopRegistry.set(alias, normalized)
  }
  return normalized
}

indexShop(DEFAULT_SHOP_CONFIG)
indexShop({
  shopId: 'luma-fashion',
  aliases: ['partner-demo'],
  shopName: 'Luma Fashion',
  logoText: 'LumaFashion',
  accentColor: '#1D4ED8',
  badgeBorderColor: '#BFDBFE',
  textColor: '#1E293B',
  defaultBackgroundPreset: 'minimal-studio',
  defaultLogoPosition: 'top-right',
})

/**
 * Register or update a shop profile at runtime for multi-tenant storefronts.
 */
export function registerShopConfig(config) {
  if (!config || typeof config !== 'object' || !config.shopId) {
    throw new Error('Cấu hình shop phải có mã shopId hợp lệ.')
  }
  return indexShop(config)
}

/**
 * Resolve effective tenant/shop configuration with optional request-level overrides.
 */
export function resolveShopConfig(shopId, overrides = {}) {
  const key = String(shopId || DEFAULT_SHOP_CONFIG.shopId).trim().toLowerCase()
  const base = shopRegistry.get(key) || {
    ...DEFAULT_SHOP_CONFIG,
    shopId: key || DEFAULT_SHOP_CONFIG.shopId,
  }

  const safeOverrides = {}
  if (typeof overrides.shopName === 'string' && overrides.shopName.trim()) {
    safeOverrides.shopName = overrides.shopName.trim().slice(0, 60)
  }
  if (typeof overrides.logoText === 'string' && overrides.logoText.trim()) {
    safeOverrides.logoText = overrides.logoText.trim().slice(0, 32)
  }
  if (typeof overrides.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(overrides.accentColor.trim())) {
    safeOverrides.accentColor = overrides.accentColor.trim()
  }

  return {
    ...base,
    ...safeOverrides,
  }
}

/**
 * Return serializable preset metadata for a given shop.
 */
export function getShopPresetsMetadata(shopId, overrides = {}) {
  const shop = resolveShopConfig(shopId, overrides)
  return {
    shop: {
      shopId: shop.shopId,
      shopName: shop.shopName,
      logoText: shop.logoText,
      accentColor: shop.accentColor,
      defaultBackgroundPreset: shop.defaultBackgroundPreset,
      defaultLogoPosition: shop.defaultLogoPosition,
      maxUploadBytes: shop.maxUploadBytes,
      maxOutputDimension: shop.maxOutputDimension,
    },
    backgroundPresets: shop.allowedBackgroundPresets
      .map((id) => BACKGROUND_PRESETS[id])
      .filter(Boolean)
      .map(({ id, label, description, swatch }) => ({ id, label, description, swatch })),
    logoPositions: Object.values(LOGO_POSITIONS),
  }
}

export function listRegisteredShops() {
  const seen = new Set()
  const items = []
  for (const config of shopRegistry.values()) {
    if (seen.has(config.shopId)) continue
    seen.add(config.shopId)
    items.push({
      shopId: config.shopId,
      shopName: config.shopName,
      logoText: config.logoText,
      accentColor: config.accentColor,
    })
  }
  return items
}
