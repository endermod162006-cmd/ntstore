const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/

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
 * Validate login form fields and return a map of field errors.
 */
export function validateLoginForm({ identifier, password }) {
  const errors = {}
  const trimmedIdentifier = identifier.trim()

  if (!trimmedIdentifier) {
    errors.identifier = 'Vui lòng nhập email.'
  } else if (!isValidEmail(trimmedIdentifier)) {
    errors.identifier = 'Email chưa đúng định dạng.'
  }

  if (!password) {
    errors.password = 'Vui lòng nhập mật khẩu.'
  } else if (password.length < 6) {
    errors.password = 'Mật khẩu cần có ít nhất 6 ký tự.'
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
