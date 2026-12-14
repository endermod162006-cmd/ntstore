import demoCatalog from './demoCatalog.json' with { type: 'json' }
import {
  FIXED_CATEGORY_LIST,
  FIXED_CATEGORY_TREE,
  resolveCategoryHierarchy,
} from './categories.js'

export const categories = FIXED_CATEGORY_LIST
export { FIXED_CATEGORY_TREE as categoryTree }

function demoProduct({ stock, categorySlug, ...item }, category) {
  const productCode = `DEMO-${item.id.toUpperCase()}`
  const { root, group, productType } = resolveCategoryHierarchy(categorySlug || category)
  const variants = Object.entries(stock).map(([size, quantity]) => ({
    id: `${item.id}-${size}`,
    sku: `${productCode}-${size}`,
    attributes: size === 'OS' ? {} : { 'Cỡ': size.replace(/(\d)M$/, '$1 tháng').replace(/Y$/, ' tuổi') },
    price: item.price,
    quantity,
  }))
  return {
    ...item,
    productCode,
    category: root?.slug || category,
    categoryLabel: productType ? `${group.title} · ${productType.title}` : root?.title || '',
    groupSlug: group?.slug || null,
    groupName: group?.title || null,
    productTypeSlug: productType?.slug || null,
    productTypeName: productType?.title || null,
    image: `/catalog/${item.id}.webp`,
    variants,
    variantId: variants[0].id,
    isDemo: true,
  }
}

export const productsByCategory = import.meta.env?.PROD ? {} : Object.fromEntries(
  categories.map(({ id }) => [
    id,
    demoCatalog.filter((item) => item.id.startsWith(`${id}-`))
      .map((item) => demoProduct(item, id))
      .sort((a, b) => b.soldCount - a.soldCount || a.id.localeCompare(b.id)),
  ]),
)

export const formatPrice = (value) => new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
}).format(value)

export const formatSold = (value) => new Intl.NumberFormat('vi-VN').format(value)
