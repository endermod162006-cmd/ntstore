const CATEGORY_PREFIX = Object.freeze({
  women: 'NU',
  men: 'NAM',
  kids: 'TE',
  baby: 'SS',
})

const PRODUCT_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,39}$/

/**
 * Strip Vietnamese accents and normalize a text fragment for uppercase SKU/product codes.
 */
export function normalizeCodeSegment(value, maxLength = 24) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '')
}

/**
 * Build a URL-friendly slug from a Vietnamese product or category name.
 */
export function slugFromName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/**
 * Validate product code format matching the PostgreSQL constraint.
 */
export function isValidProductCode(value) {
  return PRODUCT_CODE_REGEX.test(String(value ?? '').trim().toUpperCase())
}

/**
 * Generate a unique store product code like NU-ATB-01 or NAM-PL-02.
 */
export function buildProductCode({ categorySlug = '', productName = '', existingCodes = [] } = {}) {
  const normalizedSlug = String(categorySlug).trim().toLowerCase()
  const rootSlug = normalizedSlug.split('-')[0]
  const prefix = CATEGORY_PREFIX[normalizedSlug] || CATEGORY_PREFIX[rootSlug] || normalizeCodeSegment(categorySlug, 4) || 'SP'
  const words = normalizeCodeSegment(productName, 60)
    .split('-')
    .filter(Boolean)
  const initials = words.slice(0, 3).map((word) => word[0]).join('') || 'SP'
  const base = `${prefix}-${initials}`.slice(0, 34)
  const used = new Set(existingCodes.map((code) => String(code ?? '').trim().toUpperCase()).filter(Boolean))

  for (let index = 1; index <= 999; index += 1) {
    const candidate = `${base}-${String(index).padStart(2, '0')}`
    if (!used.has(candidate)) return candidate
  }
  return `${base}-${Date.now().toString(36).toUpperCase().slice(-4)}`
}

/**
 * Parse comma-separated "key: value" attribute string into a plain object.
 */
export function parseVariantAttributes(text) {
  return Object.fromEntries(
    String(text ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((pair) => {
        const [key, ...rest] = pair.split(':')
        return [key.trim(), rest.join(':').trim()]
      })
      .filter(([key, value]) => key && value),
  )
}

/**
 * Generate a suggested SKU code from product code/slug and variant attributes (e.g. NAM-ATB-01-DEN-M).
 */
export function buildSkuCode({ productCode = '', productSlug = '', attributesText = '', existingSkus = [] } = {}) {
  const base = normalizeCodeSegment(productCode || productSlug || 'SP', 36) || 'SP'
  const parsed = parseVariantAttributes(attributesText)
  const entries = Object.entries(parsed)
  entries.sort(([left], [right]) => {
    const rank = (key) => {
      const k = key.toLowerCase()
      if (k === 'color' || k === 'mau' || k === 'màu') return 0
      if (k === 'size' || k === 'kich_thuoc' || k === 'kích thước') return 1
      return 2
    }
    return rank(left) - rank(right)
  })
  const attrParts = entries.map(([, value]) => normalizeCodeSegment(value, 14)).filter(Boolean)
  const raw = [base, ...attrParts].join('-').slice(0, 74).replace(/-+$/g, '')
  const used = new Set(existingSkus.map((sku) => String(sku ?? '').trim().toUpperCase()).filter(Boolean))
  if (!used.has(raw)) return raw
  for (let suffix = 2; suffix <= 99; suffix += 1) {
    const candidate = `${raw.slice(0, 76)}-${suffix}`
    if (!used.has(candidate)) return candidate
  }
  return raw
}
