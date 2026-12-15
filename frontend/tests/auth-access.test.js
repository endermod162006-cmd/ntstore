import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatRoleBadge,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  hasRole,
  resolvePostAuthDestination,
  roleHomeFromPermissions,
  safeInternalPath,
} from '../src/auth/permissions.js'
import {
  buildTabStorageKey,
  clearClientAuthStorage,
  clearOAuthNextPath,
  createAuthStorage,
  markOAuthPendingForTab,
  OAUTH_NEXT_KEY,
  OAUTH_PENDING_TAB_KEY,
  readOAuthNextPath,
  resolveTabId,
  setOAuthNextPath,
  shouldCommitAccessContext,
  TAB_ID_SESSION_KEY,
  TAB_NAME_PREFIX,
} from '../src/utils/authStorage.js'
import { validateForgotPassword, validateLoginForm, validateRegisterForm, validateStaffForm } from '../src/utils/authValidation.js'

test('permission helpers require exact grants and deny missing permissions', () => {
  const customerPermissions = new Set(['account.access', 'order.view.own'])
  assert.equal(hasPermission(customerPermissions, 'account.access'), true)
  assert.equal(hasPermission(customerPermissions, 'order.manage'), false)
  assert.equal(hasAnyPermission(customerPermissions, ['report.revenue.view', 'order.view.own']), true)
  assert.equal(hasAllPermissions(customerPermissions, ['account.access', 'order.view.own']), true)
  assert.equal(hasAllPermissions(customerPermissions, ['account.access', 'chat.assign']), false)
})

test('role helper matches only the role supplied by the trusted context', () => {
  assert.equal(hasRole('STAFF', 'STAFF'), true)
  assert.equal(hasRole('CUSTOMER', ['STAFF', 'OWNER']), false)
  assert.equal(hasRole(undefined, 'OWNER'), false)
})

test('internal redirect validation keeps same-site paths and rejects open redirects', () => {
  const originalWindow = globalThis.window
  globalThis.window = { location: { origin: 'https://shop.example' } }
  try {
    assert.equal(safeInternalPath('/account/orders?tab=open#recent'), '/account/orders?tab=open#recent')
    assert.equal(safeInternalPath('//attacker.example/path', '/account'), '/account')
    assert.equal(safeInternalPath('https://attacker.example/path', '/account'), '/account')
    assert.equal(safeInternalPath('/\\attacker.example', '/account'), '/account')
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})

test('login accepts email or username while password recovery requires email', () => {
  assert.ok(validateLoginForm({ identifier: '0912345678', password: 'secret1' }).identifier)
  assert.equal(validateForgotPassword('0912345678'), 'Email chưa đúng định dạng.')
  assert.equal(validateForgotPassword('ownernhtam'), 'Email chưa đúng định dạng.')
  assert.deepEqual(validateLoginForm({ identifier: 'tam@example.com', password: 'secret1' }), {})
  assert.deepEqual(validateLoginForm({ identifier: 'ownernhtam', password: 'secret1' }), {})
})

test('staff creation validates direct password mode and optional username', () => {
  const missingPassword = validateStaffForm({
    fullName: 'Nhân viên A',
    email: 'staff@example.com',
    username: 'staff.a',
    phone: '0912345678',
    password: '',
    sendInvite: false,
  })
  assert.equal(missingPassword.password, 'Vui lòng tạo mật khẩu cho nhân viên.')

  assert.deepEqual(validateStaffForm({
    fullName: 'Nhân viên A',
    email: 'staff@example.com',
    username: 'staff.a',
    phone: '0912345678',
    password: 'password123',
    sendInvite: false,
  }), {})

  assert.deepEqual(validateStaffForm({
    fullName: 'Nhân viên A',
    email: 'staff@example.com',
    password: '',
    sendInvite: true,
  }), {})
})

test('public registration requires customer profile details and an eight-character password', () => {
  const invalid = validateRegisterForm({
    fullName: 'Tâm',
    email: 'tam@example.com',
    phone: '',
    password: 'short',
    confirmPassword: 'short',
    acceptTerms: true,
  })
  assert.equal(invalid.password, 'Mật khẩu cần có ít nhất 8 ký tự.')
  assert.equal(invalid.confirmPassword, undefined)
  assert.deepEqual(validateRegisterForm({
    fullName: 'Tâm Nguyễn',
    email: 'tam@example.com',
    phone: '0912345678',
    password: 'correct-horse',
    confirmPassword: 'correct-horse',
    acceptTerms: true,
  }), {})
})


test('role badge formatting uses verified server role and branch scope without guessing', () => {
  assert.deepEqual(
    formatRoleBadge({ role: 'OWNER', branchName: 'Hà Nội' }),
    {
      role: 'OWNER',
      label: 'Chủ cửa hàng',
      scopeLabel: 'Toàn cửa hàng',
      tone: 'owner',
      iconKey: 'owner',
    },
  )

  assert.equal(
    formatRoleBadge({ role: 'BRANCH_MANAGER', branchName: 'Hà Nội', needsBranchAssignment: false })?.label,
    'Quản lý · Hà Nội',
  )
  assert.equal(
    formatRoleBadge({ role: 'BRANCH_MANAGER', branchName: '', needsBranchAssignment: true })?.label,
    'Quản lý · Chưa gán chi nhánh',
  )

  assert.equal(
    formatRoleBadge({ role: 'SALES_STAFF', branchName: 'TP. Hồ Chí Minh', needsBranchAssignment: false })?.label,
    'Nhân viên · TP. Hồ Chí Minh',
  )
  assert.equal(
    formatRoleBadge({ role: 'SALES_STAFF', branchName: 'Hà Nội', needsBranchAssignment: true })?.label,
    'Nhân viên · Chưa gán chi nhánh',
  )

  assert.equal(
    formatRoleBadge({ role: 'CUSTOMER' })?.label,
    'Khách hàng',
  )
  assert.equal(formatRoleBadge({ role: null }), null)
  assert.equal(formatRoleBadge({ role: 'ADMIN_FAKE' }), null)
})

test('post-auth routing directs each verified role to its permitted workspace and blocks escalation links', () => {
  const ownerPerms = ['management.access', 'branch.manage', 'report.revenue.view', 'staff.manage']
  const managerPerms = ['management.access', 'pos.transaction.create', 'approval.view', 'report.revenue.view']
  const staffPerms = ['management.access', 'pos.transaction.create', 'inventory.view']
  const customerPerms = ['account.access', 'checkout.create', 'order.view.own']

  assert.equal(roleHomeFromPermissions(ownerPerms), '/management')
  assert.equal(roleHomeFromPermissions(managerPerms), '/management')
  assert.equal(roleHomeFromPermissions(staffPerms), '/management')
  assert.equal(roleHomeFromPermissions(customerPerms), '/account')
  assert.equal(roleHomeFromPermissions([]), '/')

  // Customer attempting to use ?next=/management/reports falls back to /account
  assert.equal(
    resolvePostAuthDestination({ next: '/management/reports', permissions: customerPerms }),
    '/account',
  )
  // Staff attempting to use ?next=/management/branches (OWNER-only) falls back to /management
  assert.equal(
    resolvePostAuthDestination({ next: '/management/branches', permissions: staffPerms }),
    '/management',
  )
  // Staff deep-linking into permitted POS route works
  assert.equal(
    resolvePostAuthDestination({ next: '/management/pos', permissions: staffPerms }),
    '/management/pos',
  )
  // Owner using ?next=/account/orders (no account.access) falls back to /management
  assert.equal(
    resolvePostAuthDestination({ next: '/account/orders', permissions: ownerPerms }),
    '/management',
  )
  // Auth loop URLs and external hosts fall back safely
  assert.equal(
    resolvePostAuthDestination({ next: '/dang-nhap', permissions: customerPerms }),
    '/account',
  )
  assert.equal(
    resolvePostAuthDestination({ next: '/auth/callback?code=abc', permissions: ownerPerms }),
    '/management',
  )
  assert.equal(
    resolvePostAuthDestination({ next: 'https://evil.example/steal', permissions: ownerPerms }),
    '/management',
  )
})

function createMemoryStorage() {
  const map = new Map()
  return {
    get length() {
      return map.size
    },
    key(index) {
      return [...map.keys()][index] ?? null
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null
    },
    setItem(key, value) {
      map.set(key, String(value))
    },
    removeItem(key) {
      map.delete(key)
    },
  }
}

test('resolveTabId preserves tab identity on reload and Google OAuth COOP hop, while isolating duplicated tabs', () => {
  let seq = 0
  const nextId = () => `tab-${++seq}`

  // 1. Fresh Tab 1
  const win1 = { name: '' }
  const session1 = createMemoryStorage()
  const id1 = resolveTabId({ win: win1, sessionStore: session1, createId: nextId })
  assert.equal(id1, 'tab-1')
  assert.equal(win1.name, `${TAB_NAME_PREFIX}tab-1`)
  assert.equal(session1.getItem(TAB_ID_SESSION_KEY), 'tab-1')

  // 2. Reload on Tab 1 preserves the exact tab ID
  const id1AfterReload = resolveTabId({ win: win1, sessionStore: session1, createId: nextId })
  assert.equal(id1AfterReload, 'tab-1')

  // 3. Google OAuth redirect round-trip preserves Tab 1 even if COOP resets window.name to ''
  setOAuthNextPath('/account/checkout', id1, session1)
  markOAuthPendingForTab(id1, session1, win1)
  win1.name = '' // Simulate Cross-Origin-Opener-Policy clearing window.name on accounts.google.com
  const id1AfterOAuth = resolveTabId({ win: win1, sessionStore: session1, createId: nextId })
  assert.equal(id1AfterOAuth, 'tab-1')
  assert.equal(win1.name, `${TAB_NAME_PREFIX}tab-1`)
  assert.equal(session1.getItem(OAUTH_PENDING_TAB_KEY), null)
  assert.equal(readOAuthNextPath(id1AfterOAuth, session1), '/account/checkout')
  clearOAuthNextPath(id1AfterOAuth, session1)
  assert.equal(readOAuthNextPath(id1AfterOAuth, session1), null)

  // 4. Duplicated Tab (browser copies sessionStorage of Tab 1, clears window.name) gets new ID & wipes cloned tokens
  const key1 = buildTabStorageKey('https://wicyixityqxmazftfoaf.supabase.co', id1)
  session1.setItem(key1, '{"access_token":"owner-jwt"}')
  session1.setItem(`${key1}-code-verifier`, 'pkce-1')
  const dupSession = createMemoryStorage()
  for (let i = 0; i < session1.length; i += 1) {
    const k = session1.key(i)
    dupSession.setItem(k, session1.getItem(k))
  }
  const dupWin = { name: '' }
  const id2 = resolveTabId({ win: dupWin, sessionStore: dupSession, createId: nextId })
  assert.equal(id2, 'tab-2')
  assert.notEqual(id2, id1)
  assert.equal(dupWin.name, `${TAB_NAME_PREFIX}tab-2`)
  assert.equal(dupSession.getItem(key1), null)
  assert.equal(dupSession.getItem(`${key1}-code-verifier`), null)
  // Original Tab 1's sessionStorage remains completely intact
  assert.equal(session1.getItem(key1), '{"access_token":"owner-jwt"}')
})

test('tab-scoped authStorage uses only sessionStorage, ignores localStorage, and cleans up only current tab on signOut', () => {
  const sessionA = createMemoryStorage()
  const sessionB = createMemoryStorage()
  const localShared = createMemoryStorage()

  // Simulate leftover legacy auth token sitting in localStorage + guest cart in localStorage
  localShared.setItem('sb-wicyixityqxmazftfoaf-auth-token', '{"access_token":"legacy-local"}')
  localShared.setItem('tclothes:cart:store-1', '{"items":[1]}')

  const keyA = buildTabStorageKey('https://wicyixityqxmazftfoaf.supabase.co', 'tab-a')
  const keyB = buildTabStorageKey('https://wicyixityqxmazftfoaf.supabase.co', 'tab-b')
  assert.notEqual(keyA, keyB)
  assert.equal(keyA, 'sb-wicyixityqxmazftfoaf-auth-token-tab-a')

  const storageA = createAuthStorage(sessionA)
  const storageB = createAuthStorage(sessionB)

  // Tab A never reads stale localStorage tokens
  assert.equal(storageA.getItem('sb-wicyixityqxmazftfoaf-auth-token'), null)
  assert.equal(storageA.getItem(keyA), null)

  // Tab A & Tab B store independent tokens simultaneously
  storageA.setItem(keyA, '{"access_token":"customer-token"}')
  storageB.setItem(keyB, '{"access_token":"owner-token"}')
  assert.equal(storageA.getItem(keyA), '{"access_token":"customer-token"}')
  assert.equal(storageB.getItem(keyB), '{"access_token":"owner-token"}')

  // Signing out Tab A clears only Tab A auth & OAuth entries; Tab B and localStorage remain untouched
  setOAuthNextPath('/account/orders', 'tab-a', sessionA)
  sessionA.setItem(`${keyA}-code-verifier`, 'pkce-a')
  sessionA.setItem(OAUTH_NEXT_KEY, '/account')
  clearClientAuthStorage({ sessionStore: sessionA, storageKey: keyA, tabId: 'tab-a' })

  assert.equal(sessionA.getItem(keyA), null)
  assert.equal(sessionA.getItem(`${keyA}-code-verifier`), null)
  assert.equal(readOAuthNextPath('tab-a', sessionA), null)
  assert.equal(sessionB.getItem(keyB), '{"access_token":"owner-token"}')
  assert.equal(localShared.getItem('tclothes:cart:store-1'), '{"items":[1]}')
  assert.equal(localShared.getItem('sb-wicyixityqxmazftfoaf-auth-token'), '{"access_token":"legacy-local"}')
})

test('shouldCommitAccessContext blocks stale or cross-user RPC responses after signOut or user switch', () => {
  assert.equal(
    shouldCommitAccessContext({
      requestSeq: 2,
      latestRequestSeq: 2,
      isSigningOut: false,
      expectedUserId: 'user-owner',
      activeUserId: 'user-owner',
      resolvedUserId: 'user-owner',
    }),
    true,
  )

  // Stale response arriving after newer request started
  assert.equal(
    shouldCommitAccessContext({
      requestSeq: 1,
      latestRequestSeq: 2,
      expectedUserId: 'user-customer',
      activeUserId: 'user-owner',
      resolvedUserId: 'user-customer',
    }),
    false,
  )

  // Response arriving during or after sign-out
  assert.equal(
    shouldCommitAccessContext({
      requestSeq: 2,
      latestRequestSeq: 2,
      isSigningOut: true,
      expectedUserId: 'user-owner',
      activeUserId: 'user-owner',
      resolvedUserId: 'user-owner',
    }),
    false,
  )

  // Session user mismatch guard
  assert.equal(
    shouldCommitAccessContext({
      requestSeq: 2,
      latestRequestSeq: 2,
      expectedUserId: 'user-manager',
      activeUserId: 'user-owner',
      resolvedUserId: 'user-manager',
    }),
    false,
  )
})

test('supabaseClient, authService, and AuthPage enforce isolated storageKey, local signOut, and remove Remember Me', () => {
  const clientSrc = fs.readFileSync(path.resolve('src/services/supabaseClient.js'), 'utf8')
  const serviceSrc = fs.readFileSync(path.resolve('src/services/authService.js'), 'utf8')
  const authPageSrc = fs.readFileSync(path.resolve('src/components/AuthPage.jsx'), 'utf8')
  const authStorageSrc = fs.readFileSync(path.resolve('src/utils/authStorage.js'), 'utf8')

  const authStorageCode = authStorageSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
  assert.match(clientSrc, /storageKey:\s*authStorageKey/)
  assert.match(serviceSrc, /signOut\(\{\s*scope:\s*'local'\s*\}\)/)
  assert.doesNotMatch(authStorageCode, /localStorage/)
  assert.doesNotMatch(authPageSrc, /Ghi nhớ đăng nhập/)
  assert.doesNotMatch(authPageSrc, /rememberMe/)
})
