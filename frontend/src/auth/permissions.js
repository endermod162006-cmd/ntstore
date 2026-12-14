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

export function safeInternalPath(candidate, fallback = '/') {
  if (typeof candidate !== 'string' || !candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) {
    return fallback
  }
  try {
    const parsed = new URL(candidate, window.location.origin)
    return parsed.origin === window.location.origin ? `${parsed.pathname}${parsed.search}${parsed.hash}` : fallback
  } catch {
    return fallback
  }
}
