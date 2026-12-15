import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  FOOTER_GROUPS,
  FOOTER_PAGES,
  getAllFooterPages,
  getFooterPageByPath,
} from '../src/data/footerPages.js'

const EXPECTED_PATHS = [
  '/trung-tam-tro-giup',
  '/huong-dan-mua-hang',
  '/chinh-sach-doi-tra',
  '/chinh-sach-bao-hanh',
  '/chinh-sach-van-chuyen',
  '/cau-hoi-thuong-gap',
  '/ve-chung-toi',
  '/he-thong-cua-hang',
  '/tuyen-dung',
  '/tin-tuc',
  '/lien-he',
  '/chinh-sach-bao-mat',
  '/dieu-khoan-su-dung',
  '/chinh-sach-thanh-toan',
  '/chinh-sach-giao-hang',
  '/chinh-sach-hoan-tien',
]

test('FOOTER_GROUPS and FOOTER_PAGES expose all 16 unique Vietnamese routes', () => {
  assert.equal(FOOTER_GROUPS.length, 3)
  const groupLinks = FOOTER_GROUPS.flatMap((group) => group.links)
  assert.equal(groupLinks.length, 16)

  const uniquePaths = new Set(groupLinks.map((link) => link.path))
  assert.equal(uniquePaths.size, 16)
  assert.deepEqual([...uniquePaths], EXPECTED_PATHS)

  const allPages = getAllFooterPages()
  assert.equal(allPages.length, 16)

  for (const link of groupLinks) {
    const page = FOOTER_PAGES[link.path]
    assert.ok(page, `Missing footer page definition for ${link.path}`)
    assert.equal(page.title, link.label)
    assert.ok(page.description.length > 20)
    const minSections = page.dynamicType ? 1 : 2
    assert.ok(
      Array.isArray(page.sections) && page.sections.length >= minSections,
      `${link.path} should have at least ${minSections} section(s)`,
    )

    const sectionIds = new Set(page.sections.map((section) => section.id))
    assert.equal(sectionIds.size, page.sections.length, `Duplicate section ID in ${link.path}`)

    for (const relatedPath of page.relatedPaths || []) {
      assert.ok(FOOTER_PAGES[relatedPath], `Broken relatedPath ${relatedPath} in ${link.path}`)
      assert.notEqual(relatedPath, link.path, `Self-referencing relatedPath in ${link.path}`)
    }
  }
})

test('getFooterPageByPath normalizes trailing slashes and rejects unknown routes', () => {
  assert.equal(getFooterPageByPath('/chinh-sach-bao-mat')?.title, 'Chính sách bảo mật')
  assert.equal(getFooterPageByPath('/chinh-sach-bao-mat/')?.title, 'Chính sách bảo mật')
  assert.equal(getFooterPageByPath('/he-thong-cua-hang///')?.path, '/he-thong-cua-hang')
  assert.equal(getFooterPageByPath('/khong-ton-tai'), null)
  assert.equal(getFooterPageByPath(''), null)
})

test('footer UI and source files contain zero "Đang cập nhật" placeholders or unintegrated payment logos', () => {
  const appSource = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8')
  const footerDataSource = fs.readFileSync(path.resolve('src/data/footerPages.js'), 'utf8')
  const footerPageSource = fs.readFileSync(path.resolve('src/pages/FooterInfoPage.jsx'), 'utf8')
  const cssSource = fs.readFileSync(path.resolve('src/styles/app.css'), 'utf8')

  for (const [label, content] of [
    ['App.jsx', appSource],
    ['footerPages.js', footerDataSource],
    ['FooterInfoPage.jsx', footerPageSource],
  ]) {
    assert.doesNotMatch(content, /Đang cập nhật/i, `${label} still contains placeholder text`)
    assert.doesNotMatch(content, /chưa được triển khai/i, `${label} still contains unimplemented tooltip`)
    assert.doesNotMatch(content, /bản xem trước; đăng ký email/i, `${label} still contains dead newsletter message`)
  }

  assert.doesNotMatch(appSource, /payment-logo--(visa|master|momo)/i)
  assert.doesNotMatch(cssSource, /\.payment-logo--(visa|master|momo)/i)
  assert.match(appSource, /payment-logo--cod/)
  assert.match(appSource, /getAllFooterPages\(\)/)
  assert.match(appSource, /FooterInfoPage/)
  assert.match(appSource, /loadPublicStoreInfo/)
  assert.match(footerPageSource, /info-layout--single/)
})

test('policy and store pages align with COD, Supabase Auth, branches, and verified Vietnamese law citations', () => {
  const privacy = FOOTER_PAGES['/chinh-sach-bao-mat']
  const terms = FOOTER_PAGES['/dieu-khoan-su-dung']
  const returns = FOOTER_PAGES['/chinh-sach-doi-tra']
  const refund = FOOTER_PAGES['/chinh-sach-hoan-tien']
  const branches = FOOTER_PAGES['/he-thong-cua-hang']
  const careers = FOOTER_PAGES['/tuyen-dung']

  const flattenText = (page) => JSON.stringify(page)

  assert.match(flattenText(privacy), /Supabase Auth/)
  assert.match(flattenText(privacy), /Google OAuth/)
  assert.match(flattenText(privacy), /91\/2025\/QH15/)
  assert.match(flattenText(privacy), /13\/2023\/NĐ-CP/)
  assert.match(flattenText(terms), /52\/2013\/NĐ-CP/)
  assert.match(flattenText(terms), /19\/2023\/QH15/)
  assert.match(flattenText(returns), /Chính sách đổi trả/)
  assert.match(flattenText(returns), /Bảo hành/)
  assert.match(flattenText(returns), /Hoàn tiền/)
  assert.ok(Array.isArray(returns.sections[0].comparisonRows) && returns.sections[0].comparisonRows.length === 3)
  assert.match(flattenText(refund), /19\/2023\/QH15/)
  assert.equal(branches.dynamicType, 'branches')
  assert.match(flattenText(careers), /chưa có vị trí tuyển dụng/)
})
