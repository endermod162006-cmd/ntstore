import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MANAGEMENT_NAVIGATION,
  PERMISSION,
  ROLE_LABEL,
  hasPermission,
} from '../src/auth/permissions.js'
import { validateStaffForm } from '../src/utils/authValidation.js'

test('ROLE_LABEL maps canonical hierarchy OWNER -> BRANCH_MANAGER -> SALES_STAFF and CUSTOMER without STAFF', () => {
  assert.deepEqual(Object.keys(ROLE_LABEL).sort(), [
    'BRANCH_MANAGER',
    'CUSTOMER',
    'OWNER',
    'SALES_STAFF',
  ])
  assert.equal(ROLE_LABEL.STAFF, undefined)
})

test('MANAGEMENT_NAVIGATION exposes correct routes per role capability set', () => {
  const salesPermissions = [
    PERMISSION.managementAccess,
    PERMISSION.branchView,
    PERMISSION.categoryView,
    PERMISSION.productView,
    PERMISSION.inventoryView,
    PERMISSION.orderManage,
    PERMISSION.posTransactionCreate,
    PERMISSION.posTransactionView,
    PERMISSION.stockRequestCreate,
    PERMISSION.stockRequestView,
    PERMISSION.approvalView,
    PERMISSION.chatViewAssigned,
  ]

  const managerPermissions = [
    ...salesPermissions,
    PERMISSION.inventoryUpdate,
    PERMISSION.inventoryBranchRestock,
    PERMISSION.posTransactionApprove,
    PERMISSION.stockRequestApprove,
    PERMISSION.staffCreate,
    PERMISSION.staffUpdate,
    PERMISSION.staffDisable,
    PERMISSION.staffManage,
    PERMISSION.reportRevenueView,
    PERMISSION.chatAssign,
    PERMISSION.chatViewAll,
  ]

  const ownerPermissions = [
    ...managerPermissions,
    PERMISSION.branchManage,
    PERMISSION.inventoryReconcile,
    PERMISSION.categoryManage,
    PERMISSION.productCreate,
    PERMISSION.productUpdate,
    PERMISSION.productArchive,
    PERMISSION.productPriceUpdate,
    PERMISSION.bannerManage,
    PERMISSION.promotionManage,
    PERMISSION.storeSettingsManage,
    PERMISSION.auditView,
  ]

  const pathsFor = (perms) =>
    MANAGEMENT_NAVIGATION.filter((item) => hasPermission(perms, item.permission)).map((item) => item.path)

  const salesPaths = pathsFor(salesPermissions)
  assert.ok(salesPaths.includes('/management/pos'))
  assert.ok(salesPaths.includes('/management/approvals'))
  assert.ok(salesPaths.includes('/management/inventory'))
  assert.ok(!salesPaths.includes('/management/branches'))
  assert.ok(!salesPaths.includes('/management/staff'))
  assert.ok(!salesPaths.includes('/management/reports'))

  const managerPaths = pathsFor(managerPermissions)
  assert.ok(managerPaths.includes('/management/staff'))
  assert.ok(managerPaths.includes('/management/reports'))
  assert.ok(managerPaths.includes('/management/approvals'))
  assert.ok(!managerPaths.includes('/management/branches'))
  assert.ok(!managerPaths.includes('/management/settings'))
  assert.ok(!managerPaths.includes('/management/audit-logs'))

  const ownerPaths = pathsFor(ownerPermissions)
  assert.ok(ownerPaths.includes('/management/branches'))
  assert.ok(ownerPaths.includes('/management/audit-logs'))
  assert.ok(ownerPaths.includes('/management/settings'))

  // Legacy SALES_STAFF before branch assignment cannot open branch operational tools
  const unassignedLegacyPaths = pathsFor([
    PERMISSION.managementAccess,
    PERMISSION.branchView,
    PERMISSION.categoryView,
    PERMISSION.productView,
  ])
  assert.ok(!unassignedLegacyPaths.includes('/management/pos'))
  assert.ok(!unassignedLegacyPaths.includes('/management/inventory'))
  assert.ok(!unassignedLegacyPaths.includes('/management/approvals'))
  assert.ok(!unassignedLegacyPaths.includes('/management/orders'))
})

test('validateStaffForm enforces BRANCH_MANAGER/SALES_STAFF roles and required branch selection', () => {
  const missingBranchErrors = validateStaffForm({
    fullName: 'Nguyen Van A',
    email: 'a@example.com',
    password: 'Password123',
    roleCode: 'SALES_STAFF',
    branchId: '',
    requireBranch: true,
  })
  assert.ok(missingBranchErrors.branchId)

  const invalidRoleErrors = validateStaffForm({
    fullName: 'Nguyen Van A',
    email: 'a@example.com',
    password: 'Password123',
    roleCode: 'OWNER',
    branchId: '11111111-1111-4111-8111-111111111111',
    requireBranch: true,
  })
  assert.ok(invalidRoleErrors.roleCode)

  const validManagerErrors = validateStaffForm({
    fullName: 'Tran Quan Ly',
    email: 'manager@example.com',
    username: 'tran.manager',
    phone: '0912345678',
    password: 'Password123',
    roleCode: 'BRANCH_MANAGER',
    branchId: '11111111-1111-4111-8111-111111111111',
    requireBranch: true,
  })
  assert.deepEqual(validManagerErrors, {})
})
