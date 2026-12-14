const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const USERNAME_REGEX = /^(?!\d+$)[a-z0-9][a-z0-9._-]{2,49}$/
const PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/

/**
 * Normalize a username string by trimming whitespace and converting to lowercase.
 */
export function normalizeUsername(value) {
  return String(value ?? '').trim().toLowerCase()
}

/**
 * Check whether a string is a valid non-numeric username (3-50 chars).
 */
export function isValidUsername(value) {
  return USERNAME_REGEX.test(normalizeUsername(value))
}

/**
 * Normalize a phone number string by stripping whitespace, dots, and hyphens.
 */
export function normalizePhone(value) {
  return value.trim().replace(/[\s.-]/g, '')
}

/**
 * Check whether a string is a valid email address.
 */
export function isValidEmail(value) {
  return EMAIL_REGEX.test(value.trim())
}

/**
 * Check whether a string is a valid Vietnamese mobile number.
 */
export function isValidPhone(value) {
  return PHONE_REGEX.test(normalizePhone(value))
}

/**
 * Validate login form fields (email or username + password) and return a map of field errors.
 */
export function validateLoginForm({ identifier, password }) {
  const errors = {}
  const trimmedIdentifier = String(identifier ?? '').trim()

  if (!trimmedIdentifier) {
    errors.identifier = 'Vui lòng nhập email hoặc tên đăng nhập.'
  } else if (trimmedIdentifier.includes('@')) {
    if (!isValidEmail(trimmedIdentifier)) {
      errors.identifier = 'Email chưa đúng định dạng.'
    }
  } else if (!isValidUsername(trimmedIdentifier)) {
    errors.identifier = 'Tên đăng nhập cần từ 3 đến 50 ký tự (chữ, số, ., _, -) và không chỉ gồm số.'
  }

  if (!password) {
    errors.password = 'Vui lòng nhập mật khẩu.'
  } else if (password.length < 6) {
    errors.password = 'Mật khẩu cần có ít nhất 6 ký tự.'
  }

  return errors
}

/**
 * Validate staff creation/invitation form submitted by OWNER or BRANCH_MANAGER.
 */
export function validateStaffForm({
  fullName,
  email,
  username = '',
  phone = '',
  password = '',
  sendInvite = false,
  roleCode = 'SALES_STAFF',
  branchId = '',
  requireBranch = false,
}) {
  const errors = {}

  if (!String(fullName ?? '').trim()) {
    errors.fullName = 'Vui lòng nhập họ và tên nhân viên.'
  } else if (String(fullName).trim().length < 2) {
    errors.fullName = 'Họ và tên cần có ít nhất 2 ký tự.'
  } else if (String(fullName).trim().length > 120) {
    errors.fullName = 'Họ và tên không được vượt quá 120 ký tự.'
  }

  if (!String(email ?? '').trim()) {
    errors.email = 'Vui lòng nhập địa chỉ email.'
  } else if (!isValidEmail(String(email))) {
    errors.email = 'Địa chỉ email chưa đúng định dạng.'
  }

  if (String(username ?? '').trim() && !isValidUsername(username)) {
    errors.username = 'Tên đăng nhập cần 3–50 ký tự (chữ thường, số, ., _, -) và không chỉ gồm số.'
  }

  if (String(phone ?? '').trim() && !isValidPhone(String(phone))) {
    errors.phone = 'Số điện thoại cần theo định dạng Việt Nam (ví dụ: 0912345678).'
  }

  if (!['BRANCH_MANAGER', 'SALES_STAFF'].includes(roleCode)) {
    errors.roleCode = 'Vai trò hợp lệ là Quản lý chi nhánh hoặc Nhân viên bán hàng.'
  }

  if (requireBranch && !String(branchId ?? '').trim()) {
    errors.branchId = 'Vui lòng chọn chi nhánh làm việc.'
  }

  if (!sendInvite) {
    if (!password) {
      errors.password = 'Vui lòng tạo mật khẩu cho nhân viên.'
    } else if (password.length < 8) {
      errors.password = 'Mật khẩu cần có ít nhất 8 ký tự.'
    }
  }

  return errors
}

/**
 * Validate registration form fields and return a map of field errors.
 */
export function validateRegisterForm({ fullName, email, phone, password, confirmPassword, acceptTerms }) {
  const errors = {}

  if (!fullName.trim()) {
    errors.fullName = 'Vui lòng nhập họ và tên.'
  } else if (fullName.trim().length < 2) {
    errors.fullName = 'Họ và tên cần có ít nhất 2 ký tự.'
  } else if (fullName.trim().length > 120) {
    errors.fullName = 'Họ và tên không được vượt quá 120 ký tự.'
  }

  if (!email.trim()) {
    errors.email = 'Vui lòng nhập địa chỉ email.'
  } else if (!isValidEmail(email)) {
    errors.email = 'Địa chỉ email chưa đúng định dạng.'
  }

  if (phone.trim() && !isValidPhone(phone)) {
    errors.phone = 'Số điện thoại cần theo định dạng Việt Nam (ví dụ: 0912345678).'
  }

  if (!password) {
    errors.password = 'Vui lòng tạo mật khẩu.'
  } else if (password.length < 8) {
    errors.password = 'Mật khẩu cần có ít nhất 8 ký tự.'
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Vui lòng xác nhận lại mật khẩu.'
  } else if (confirmPassword !== password) {
    errors.confirmPassword = 'Mật khẩu xác nhận chưa trùng khớp.'
  }

  if (!acceptTerms) {
    errors.acceptTerms = 'Bạn cần đồng ý với Điều khoản sử dụng và Chính sách bảo mật.'
  }

  return errors
}

/**
 * Validate forgot password request field.
 */
export function validateForgotPassword(identifier) {
  const trimmed = identifier.trim()
  if (!trimmed) {
    return 'Vui lòng nhập email đã đăng ký.'
  }
  if (!isValidEmail(trimmed)) {
    return 'Email chưa đúng định dạng.'
  }
  return ''
}
