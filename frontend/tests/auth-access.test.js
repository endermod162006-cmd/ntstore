import test from 'node:test'
import assert from 'node:assert/strict'
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  hasRole,
  safeInternalPath,
} from '../src/auth/permissions.js'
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
