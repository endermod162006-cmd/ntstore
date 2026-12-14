import assert from 'node:assert/strict'
import test from 'node:test'
import demoCatalog from '../src/data/demoCatalog.json' with { type: 'json' }
import {
  buildCategoryTreeFromRows,
  CATEGORY_NODE_BY_SLUG,
  FIXED_CATEGORY_GROUPS,
  FIXED_CATEGORY_NODES,
  FIXED_CATEGORY_TREE,
  FIXED_PRODUCT_TYPES,
  getRootSlugFromCategorySlug,
  productMatchesCategoryFilter,
  resolveCategoryHierarchy,
} from '../src/data/categories.js'
import { productsByCategory } from '../src/data/products.js'

const EXPECTED_TAXONOMY = {
  women: {
    title: 'Thời trang nữ',
    groups: {
      'Áo nữ': ['Áo thun', 'Áo sơ mi', 'Áo polo', 'Áo croptop', 'Áo hai dây', 'Áo ba lỗ'],
      'Quần nữ': ['Quần jeans', 'Quần tây', 'Quần short', 'Quần legging', 'Quần ống rộng', 'Quần jogger'],
      'Váy và đầm': ['Đầm dài', 'Đầm ngắn', 'Đầm công sở', 'Đầm dự tiệc', 'Đầm maxi'],
      'Chân váy': ['Chân váy chữ A', 'Chân váy ngắn', 'Chân váy dài'],
      'Áo khoác': ['Áo blazer', 'Áo cardigan', 'Áo khoác jeans', 'Áo khoác da', 'Áo khoác chống nắng'],
      'Giày dép': ['Giày cao gót', 'Sneaker', 'Sandal', 'Dép', 'Boots'],
      'Túi xách': ['Túi đeo chéo', 'Túi xách tay', 'Túi tote', 'Balo'],
      'Phụ kiện': ['Mũ', 'Kính', 'Thắt lưng', 'Trang sức', 'Khăn choàng', 'Tất'],
    },
  },
  men: {
    title: 'Thời trang nam',
    groups: {
      'Áo nam': ['Áo thun', 'Áo polo', 'Áo sơ mi', 'Áo ba lỗ', 'Áo len'],
      'Quần nam': ['Quần jeans', 'Quần tây', 'Quần kaki', 'Quần short', 'Quần jogger', 'Quần cargo'],
      'Áo khoác': ['Áo bomber', 'Áo hoodie', 'Áo khoác jeans', 'Áo khoác da', 'Áo khoác gió'],
      'Vest và suit': ['Áo vest', 'Bộ suit', 'Áo blazer', 'Áo ghi lê'],
      'Giày dép': ['Sneaker', 'Giày tây', 'Giày lười', 'Sandal', 'Dép', 'Boots'],
      'Túi và balo': ['Balo', 'Túi đeo chéo', 'Túi công sở', 'Ví'],
      'Phụ kiện': ['Mũ', 'Kính', 'Cà vạt', 'Thắt lưng', 'Đồng hồ', 'Tất'],
    },
  },
  kids: {
    title: 'Thời trang trẻ em',
    groups: {
      'Bé trai': ['Áo thun', 'Áo sơ mi', 'Áo polo', 'Quần jeans', 'Quần short', 'Quần dài'],
      'Bé gái': ['Áo thun', 'Áo kiểu', 'Đầm', 'Chân váy', 'Quần jeans', 'Quần legging'],
      'Áo khoác': ['Áo hoodie', 'Áo khoác gió', 'Áo khoác len'],
    },
  },
  baby: {
    title: 'Thời trang em bé',
    groups: {
      'Đồ sơ sinh': ['Áo sơ sinh', 'Quần sơ sinh', 'Bộ sơ sinh'],
      'Bodysuit': ['Bodysuit dài tay', 'Bodysuit ngắn tay', 'Bodysuit sát nách'],
      'Romper & Jumpsuit': ['Đồ liền thân dài', 'Đồ liền thân ngắn'],
      'Áo em bé': ['Áo thun', 'Áo len', 'Áo cài khuy'],
      'Quần em bé': ['Quần dài', 'Quần short', 'Quần đóng bỉm'],
    },
  },
}

test('fixed category taxonomy matches exactly 4 roots, 23 groups, and 105 product types', () => {
  assert.equal(Object.isFrozen(FIXED_CATEGORY_TREE), true)
  assert.equal(FIXED_CATEGORY_TREE.length, 4)
  assert.equal(FIXED_CATEGORY_GROUPS.length, 23)
  assert.equal(FIXED_PRODUCT_TYPES.length, 105)
  assert.equal(FIXED_CATEGORY_NODES.length, 132)

  const slugSet = new Set()
  for (const node of FIXED_CATEGORY_NODES) {
    assert.match(node.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/)
    assert.equal(slugSet.has(node.slug), false, `Duplicate slug: ${node.slug}`)
    slugSet.add(node.slug)
  }

  for (const root of FIXED_CATEGORY_TREE) {
    const expectedRoot = EXPECTED_TAXONOMY[root.slug]
    assert.ok(expectedRoot, `Unexpected root ${root.slug}`)
    assert.equal(root.title, expectedRoot.title)
    assert.deepEqual(
      root.groups.map((group) => group.title),
      Object.keys(expectedRoot.groups),
    )
    for (const group of root.groups) {
      assert.deepEqual(
        group.items.map((item) => item.title),
        expectedRoot.groups[group.title],
      )
    }
  }
})

test('hierarchy resolution and product filtering work across all 3 levels', () => {
  const { root, group, productType } = resolveCategoryHierarchy('women-ao-nu-ao-so-mi')
  assert.equal(root?.slug, 'women')
  assert.equal(group?.slug, 'women-ao-nu')
  assert.equal(productType?.slug, 'women-ao-nu-ao-so-mi')
  assert.equal(getRootSlugFromCategorySlug('kids-be-trai-ao-polo'), 'kids')

  const sample = productsByCategory.women.find((item) => item.id === 'women-03')
  assert.ok(sample)
  assert.equal(sample.groupSlug, 'women-ao-nu')
  assert.equal(sample.productTypeSlug, 'women-ao-nu-ao-so-mi')
  assert.equal(productMatchesCategoryFilter(sample, 'women'), true)
  assert.equal(productMatchesCategoryFilter(sample, 'women-ao-nu'), true)
  assert.equal(productMatchesCategoryFilter(sample, 'women-ao-nu-ao-so-mi'), true)
  assert.equal(productMatchesCategoryFilter(sample, 'women-ao-nu-ao-thun'), false)
  assert.equal(productMatchesCategoryFilter(sample, 'women-quan-nu'), false)

  const built = buildCategoryTreeFromRows(
    FIXED_CATEGORY_NODES.map((node, index) => ({
      id: `uuid-${index}`,
      slug: node.slug,
      name: node.title,
      description: node.level === 1 ? 'Mô tả test' : '',
      is_active: true,
    })),
  )
  assert.equal(built.length, 4)
  assert.equal(built[0].groups[0].items[0].title, 'Áo thun')
})

test('all demoCatalog entries map to approved fixed category slugs', () => {
  for (const item of demoCatalog) {
    assert.ok(CATEGORY_NODE_BY_SLUG[item.categorySlug], `Missing category node for ${item.id}: ${item.categorySlug}`)
  }
})
