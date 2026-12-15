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
  clearClientAuthStorage,
  createAuthStorage,
  OAUTH_NEXT_KEY,
  REMEMBER_SESSION_KEY,
  setRememberSessionPreference,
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

test('authStorage respects rememberMe preference and clearClientAuthStorage purges tokens on sign-out', () => {
  const localStore = createMemoryStorage()
  const sessionStore = createMemoryStorage()
  const storage = createAuthStorage(localStore, sessionStore)

  // Remember Me = false stores Supabase tokens strictly in sessionStorage and removes from localStorage
  localStore.setItem('sb-testref-auth-token', '{"access_token":"old"}')
  setRememberSessionPreference(false, sessionStore)
  storage.setItem('sb-testref-auth-token', '{"access_token":"session-only"}')
  assert.equal(localStore.getItem('sb-testref-auth-token'), null)
  assert.equal(sessionStore.getItem('sb-testref-auth-token'), '{"access_token":"session-only"}')

  // Remember Me = true moves tokens into localStorage
  setRememberSessionPreference(true, sessionStore)
  storage.setItem('sb-testref-auth-token', '{"access_token":"remembered"}')
  assert.equal(localStore.getItem('sb-testref-auth-token'), '{"access_token":"remembered"}')
  assert.equal(sessionStore.getItem('sb-testref-auth-token'), null)

  // Sign-out cleanup wipes auth tokens & OAuth return path without touching guest cart
  sessionStore.setItem(OAUTH_NEXT_KEY, '/management/orders')
  localStore.setItem('tclothes:cart:store-1', '{"items":[1]}')
  clearClientAuthStorage({ localStore, sessionStore })

  assert.equal(localStore.getItem('sb-testref-auth-token'), null)
  assert.equal(sessionStore.getItem('sb-testref-auth-token'), null)
  assert.equal(sessionStore.getItem(OAUTH_NEXT_KEY), null)
  assert.equal(sessionStore.getItem(REMEMBER_SESSION_KEY), null)
  assert.equal(localStore.getItem('tclothes:cart:store-1'), '{"items":[1]}')
})
