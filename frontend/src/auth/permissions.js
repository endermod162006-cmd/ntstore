export const PERMISSION = Object.freeze({
  managementAccess: 'management.access',
  accountAccess: 'account.access',
  profileViewOwn: 'profile.view.own',
  profileUpdateOwn: 'profile.update.own',
  customerAddressManage: 'customer.address.manage',
  categoryView: 'category.view',
  productView: 'product.view',
  productCreate: 'product.create',
  productUpdate: 'product.update',
  productArchive: 'product.archive',
  productPriceUpdate: 'product.price.update',
  categoryManage: 'category.manage',
  branchView: 'branch.view',
  branchManage: 'branch.manage',
  inventoryView: 'inventory.view',
  inventoryUpdate: 'inventory.update',
  inventoryBranchRestock: 'inventory.branch.restock',
  inventoryReconcile: 'inventory.reconcile',
  posTransactionCreate: 'pos.transaction.create',
  posTransactionView: 'pos.transaction.view',
  posTransactionApprove: 'pos.transaction.approve',
  stockRequestCreate: 'stock.request.create',
  stockRequestView: 'stock.request.view',
  stockRequestApprove: 'stock.request.approve',
  approvalView: 'approval.view',
  cartManage: 'cart.manage',
  orderCreate: 'order.create',
  orderViewOwn: 'order.view.own',
  orderManage: 'order.manage',
  checkoutCreate: 'checkout.create',
  favoriteManage: 'favorite.manage',
  reviewCreate: 'review.create',
  chatSend: 'chat.send',
  chatReply: 'chat.reply',
  chatPin: 'chat.pin',
  chatMessagePin: 'chat.message.pin',
  chatAttachmentUpload: 'chat.attachment.upload',
  chatNoteCreate: 'chat.note.create',
  chatViewAssigned: 'chat.view.assigned',
  chatViewAll: 'chat.view.all',
  chatAssign: 'chat.assign',
  chatClose: 'chat.close',
  staffCreate: 'staff.create',
  staffUpdate: 'staff.update',
  staffDisable: 'staff.disable',
  staffManage: 'staff.manage',
  bannerManage: 'banner.manage',
  promotionManage: 'promotion.manage',
  reportRevenueView: 'report.revenue.view',
  reportProfitView: 'report.profit.view',
  storeSettingsManage: 'store.settings.manage',
  auditView: 'audit.view',
})

export const ROLE_LABEL = Object.freeze({
  CUSTOMER: 'Khách hàng',
  SALES_STAFF: 'Nhân viên bán hàng',
  BRANCH_MANAGER: 'Quản lý chi nhánh',
  OWNER: 'Chủ cửa hàng',
})

export const MANAGEMENT_NAVIGATION = Object.freeze([
  { label: 'Tổng quan', path: '/management', permission: PERMISSION.managementAccess },
  { label: 'Chi nhánh', path: '/management/branches', permission: PERMISSION.branchManage },
  { label: 'Bán tại quầy', path: '/management/pos', permission: PERMISSION.posTransactionCreate },
  { label: 'Phê duyệt', path: '/management/approvals', permission: PERMISSION.approvalView },
  { label: 'Tồn kho', path: '/management/inventory', permission: PERMISSION.inventoryView },
  { label: 'Đơn hàng online', path: '/management/orders', permission: PERMISSION.orderManage },
  { label: 'Sản phẩm', path: '/management/products', permission: PERMISSION.productView },
  { label: 'Danh mục', path: '/management/categories', permission: PERMISSION.categoryManage },
  { label: 'Tin nhắn', path: '/management/messages', permission: PERMISSION.chatViewAssigned },
  { label: 'Nhân viên', path: '/management/staff', permission: PERMISSION.staffManage },
  { label: 'Doanh thu', path: '/management/reports', permission: PERMISSION.reportRevenueView },
  { label: 'Banner', path: '/management/banners', permission: PERMISSION.bannerManage },
  { label: 'Khuyến mãi', path: '/management/promotions', permission: PERMISSION.promotionManage },
  { label: 'Cài đặt cửa hàng', path: '/management/settings', permission: PERMISSION.storeSettingsManage },
  { label: 'Nhật ký hoạt động', path: '/management/audit-logs', permission: PERMISSION.auditView },
])

export const ACCOUNT_NAVIGATION = Object.freeze([
  { label: 'Thông tin cá nhân', path: '/account/profile', permission: PERMISSION.profileViewOwn },
  { label: 'Đơn hàng của tôi', path: '/account/orders', permission: PERMISSION.orderViewOwn },
  { label: 'Sản phẩm yêu thích', path: '/account/favorites', permission: PERMISSION.favoriteManage },
  { label: 'Tin nhắn', path: '/account/messages', permission: PERMISSION.chatSend },
  { label: 'Địa chỉ giao hàng', path: '/account/addresses', permission: PERMISSION.customerAddressManage },
])

export function permissionSet(permissions) {
  if (permissions instanceof Set) return permissions
  if (Array.isArray(permissions)) return new Set(permissions.filter((item) => typeof item === 'string'))
  return new Set()
}

export function hasPermission(permissions, permission) {
  if (!permission) return true
  return permissionSet(permissions).has(permission)
}

export function hasAnyPermission(permissions, required = []) {
  const available = permissionSet(permissions)
  return required.some((permission) => available.has(permission))
}

export function hasAllPermissions(permissions, required = []) {
  const available = permissionSet(permissions)
  return required.every((permission) => available.has(permission))
}

export function hasRole(role, requiredRole) {
  if (Array.isArray(requiredRole)) return requiredRole.includes(role)
  return role === requiredRole
}

const AUTH_ENTRY_PATHS = ['/dang-nhap', '/dang-ky', '/quen-mat-khau', '/auth/callback', '/reset-password']

export function safeInternalPath(candidate, fallback = '/') {
  if (typeof candidate !== 'string' || !candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) {
    return fallback
  }
  const baseOrigin = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://tclothes.local'
  try {
    const parsed = new URL(candidate, baseOrigin)
    return parsed.origin === baseOrigin ? `${parsed.pathname}${parsed.search}${parsed.hash}` : fallback
  } catch {
    return fallback
  }
}

/**
 * Format a verified server role and branch scope into non-color-only badge metadata.
 * Returns null for unknown/unverified roles so client UI never fabricates a role.
 */
export function formatRoleBadge({ role, branchName = '', needsBranchAssignment = false } = {}) {
  const cleanBranch = String(branchName ?? '').trim()
  switch (role) {
    case 'OWNER':
      return {
        role,
        label: 'Chủ cửa hàng',
        scopeLabel: 'Toàn cửa hàng',
        tone: 'owner',
        iconKey: 'owner',
      }
    case 'BRANCH_MANAGER': {
      const hasBranch = Boolean(cleanBranch) && !needsBranchAssignment
      return {
        role,
        label: hasBranch ? `Quản lý · ${cleanBranch}` : 'Quản lý · Chưa gán chi nhánh',
        scopeLabel: hasBranch ? `Chi nhánh ${cleanBranch}` : 'Chưa gán chi nhánh',
        tone: 'manager',
        iconKey: 'manager',
      }
    }
    case 'SALES_STAFF': {
      const hasBranch = Boolean(cleanBranch) && !needsBranchAssignment
      return {
        role,
        label: hasBranch ? `Nhân viên · ${cleanBranch}` : 'Nhân viên · Chưa gán chi nhánh',
        scopeLabel: hasBranch ? `Chi nhánh ${cleanBranch}` : 'Chưa gán chi nhánh',
        tone: 'staff',
        iconKey: 'staff',
      }
    }
    case 'CUSTOMER':
      return {
        role,
        label: 'Khách hàng',
        scopeLabel: 'Tài khoản mua sắm',
        tone: 'customer',
        iconKey: 'customer',
      }
    default:
      return null
  }
}

/**
 * Determine default home route for a verified permission set.
 */
export function roleHomeFromPermissions(permissions) {
  if (hasPermission(permissions, PERMISSION.managementAccess)) return '/management'
  if (hasPermission(permissions, PERMISSION.accountAccess)) return '/account'
  return '/'
}

/**
 * Resolve post-authentication redirect target strictly against server-verified permissions.
 */
export function resolvePostAuthDestination({ next = '', permissions = [] } = {}) {
  const fallback = roleHomeFromPermissions(permissions)
  const target = safeInternalPath(next, fallback)
  const pathname = target.split('?')[0].split('#')[0]

  if (AUTH_ENTRY_PATHS.some((entry) => pathname === entry || pathname.startsWith(`${entry}/`))) {
    return fallback
  }

  if (pathname === '/management' || pathname.startsWith('/management/')) {
    if (!hasPermission(permissions, PERMISSION.managementAccess)) return fallback
    const matched = MANAGEMENT_NAVIGATION.find(
      (item) => item.path !== '/management' && (pathname === item.path || pathname.startsWith(`${item.path}/`)),
    )
    if (matched && !hasPermission(permissions, matched.permission)) return fallback
    return target
  }

  if (pathname === '/account' || pathname.startsWith('/account/')) {
    if (!hasPermission(permissions, PERMISSION.accountAccess)) return fallback
    if ((pathname === '/account/checkout' || pathname.startsWith('/account/checkout/')) && !hasPermission(permissions, PERMISSION.checkoutCreate)) {
      return fallback
    }
    const matched = ACCOUNT_NAVIGATION.find(
      (item) => pathname === item.path || pathname.startsWith(`${item.path}/`),
    )
    if (matched && !hasPermission(permissions, matched.permission)) return fallback
    return target
  }

  return target
}
