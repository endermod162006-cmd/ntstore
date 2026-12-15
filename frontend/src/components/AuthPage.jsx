import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Home,
  Info,
  LoaderCircle,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  UserRound,
  X,
} from 'lucide-react'
import authLoginRack from '../assets/auth-login-rack.jpg'
import authRegisterRack from '../assets/auth-register-rack.jpg'
import { useAuth } from '../auth/AuthProvider'
import { AuthField } from './AuthField'
import { BrandLogoWordmark, GoogleLogo } from './BrandMark'
import {
  validateForgotPassword,
  validateLoginForm,
  validateRegisterForm,
} from '../utils/authValidation'

const SHOWCASE_COPY = {
  login: {
    title: 'Phong cách thời trang hiện đại',
    description: 'Khám phá bộ sưu tập mới nhất của T-clothes ngay hôm nay!',
    image: authLoginRack,
    imageAlt: 'Giá treo trang phục tông kem, xanh bạc hà, rêu và hồng phấn cùng túi mua sắm T-clothes',
  },
  register: {
    title: 'Tham gia T-clothes ngay!',
    description: 'Tạo tài khoản để mua sắm nhanh hơn, theo dõi đơn hàng và nhận nhiều ưu đãi hấp dẫn.',
    image: authRegisterRack,
    imageAlt: 'Giá treo áo sơ mi nơ cổ xanh bạc hà, đầm hồng pastel cùng bình hoa và túi T-clothes',
  },
}

const LEGAL_CONTENT = {
  terms: {
    title: 'Điều khoản sử dụng (bản tóm tắt)',
    paragraphs: [
      'Tài khoản được dùng để xác thực khách hàng và truy cập các tính năng theo quyền của T-clothes.',
      'Nội dung này là bản tóm tắt giao diện; cửa hàng cần bổ sung và phê duyệt điều khoản pháp lý chính thức trước khi mở đăng ký công khai.',
    ],
  },
  privacy: {
    title: 'Chính sách bảo mật (bản tóm tắt)',
    paragraphs: [
      'Khi Supabase được cấu hình, email và mật khẩu được xử lý bởi Supabase Auth; hồ sơ lưu họ tên và số điện thoại theo quyền truy cập trong database.',
      'Không nhập thông tin thật khi dự án chưa được cấu hình bởi chủ sở hữu. Nội dung chính sách pháp lý cần được cửa hàng phê duyệt trước khi vận hành.',
    ],
  },
}

/**
 * Four-point decorative sparkle star matching the boutique showcase style.
 */
function SparkleStar({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 1.5c.8 5.2 2.3 6.7 7.5 7.5-5.2.8-6.7 2.3-7.5 7.5-.8-5.2-2.3-6.7-7.5-7.5 5.2-.8 6.7-2.3 7.5-7.5Z"
      />
    </svg>
  )
}

/**
 * Flowing bottom wave ribbons for the showcase panel (emerald-mint for login, pink-mint for register).
 */
function ShowcaseWaves({ mode }) {
  return (
    <svg
      className="auth-showcase__waves"
      viewBox="0 0 440 120"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {mode === 'register' && (
        <path
          d="M0 44 C 76 12, 138 96, 232 68 C 318 42, 376 74, 440 36 L 440 120 L 0 120 Z"
          fill="var(--brand-pink)"
          opacity="0.58"
        />
      )}
      <path
        d="M0 86 C 95 48, 175 104, 286 58 C 352 31, 405 18, 440 28 L 440 120 L 0 120 Z"
        fill="var(--brand-jade)"
        opacity="0.72"
      />
      <path
        d="M0 100 C 86 68, 166 116, 272 78 C 344 52, 402 44, 440 58 L 440 120 L 0 120 Z"
        fill="var(--accent-primary)"
      />
    </svg>
  )
}

/**
 * Shared Google OAuth button and divider section (Apple removed per user requirement).
 */
function GoogleAuthSection({ label, onGoogleClick, disabled = false, isPending = false }) {
  return (
    <div className="auth-social">
      <div className="auth-divider">
        <span>{label}</span>
      </div>
      <button type="button" className="auth-google-btn" onClick={onGoogleClick} disabled={disabled} aria-busy={isPending ? 'true' : undefined}>
        {isPending ? <LoaderCircle size={18} className="auth-inline-spinner" aria-hidden="true" /> : <GoogleLogo />}
        <span>{isPending ? 'Đang chuyển hướng tới Google...' : 'Tiếp tục với Google'}</span>
      </button>
    </div>
  )
}

/**
 * Accessible status banner used for authentication results, retry actions, and validation summaries.
 */
function AuthStatusBanner({ status, retryDisabled = false }) {
  if (!status) return null
  const Icon = status.type === 'success' ? CheckCircle2 : status.type === 'error' ? AlertCircle : Info
  const isError = status.type === 'error'
  return (
    <div
      className={`auth-status auth-status--${status.type}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
    >
      <Icon size={18} className="auth-status__icon" aria-hidden="true" />
      <div className="auth-status__content">
        <span>{status.message}</span>
        {typeof status.onRetry === 'function' && (
          <button
            type="button"
            className="auth-status__retry"
            onClick={status.onRetry}
            disabled={retryDisabled}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>{status.retryLabel || 'Thử lại'}</span>
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * Native dialog displaying Terms of Use or Privacy Policy summary.
 */
function LegalNoticeDialog({ topic, onClose }) {
  const ref = useRef(null)
  const details = topic ? LEGAL_CONTENT[topic] : null

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (topic && !dialog.open) dialog.showModal()
    if (!topic && dialog.open) dialog.close()
  }, [topic])

  return (
    <dialog
      ref={ref}
      className="app-dialog auth-legal-dialog"
      aria-labelledby="auth-legal-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="dialog-topline">
        <span className="dialog-brand">T-clothes</span>
        <button type="button" className="close-button" aria-label="Đóng" onClick={onClose}>
          <X aria-hidden="true" />
        </button>
      </div>
      <div className="dialog-content">
        <h2 id="auth-legal-title">{details?.title || ''}</h2>
        {details?.paragraphs.map((paragraph) => (
          <p key={paragraph} className="auth-legal-dialog__text">
            {paragraph}
          </p>
        ))}
        <div className="auth-legal-dialog__actions">
          <button type="button" className="button button--primary" onClick={onClose}>
            Đã hiểu
          </button>
        </div>
      </div>
    </dialog>
  )
}

function isRetryableAuthError(error) {
  const message = String(error?.message || '').toLowerCase()
  const code = String(error?.code || '').toLowerCase()
  if (code === 'invalid_credentials' || message.includes('invalid login credentials') || message.includes('chưa chính xác') || message.includes('vô hiệu hóa')) {
    return false
  }
  return true
}

function authErrorMessage(error, fallback) {
  const raw = String(error?.message || '').trim()
  const message = raw.toLowerCase()
  const code = String(error?.code || '').toLowerCase()
  if (message.includes('tên đăng nhập hoặc mật khẩu chưa chính xác') || message.includes('tài khoản đã bị vô hiệu hóa') || message.includes('tên đăng nhập đã được sử dụng')) {
    return raw
  }
  if (message.includes('failed to fetch') || message.includes('networkerror') || message.includes('network error')) {
    return 'Không thể kết nối máy chủ. Hãy kiểm tra kết nối mạng rồi nhấn Thử lại.'
  }
  if (message.includes('invalid login credentials') || code === 'invalid_credentials') return 'Tên đăng nhập, email hoặc mật khẩu chưa chính xác.'
  if (message.includes('email not confirmed') || code === 'email_not_confirmed') return 'Email chưa được xác minh. Hãy mở thư xác minh trong hộp thư của bạn.'
  if (message.includes('password should be at least') || code === 'weak_password') return 'Mật khẩu chưa đáp ứng độ dài tối thiểu.'
  if (code.includes('rate_limit') || message.includes('rate limit') || message.includes('too many requests') || message.includes('only request this after')) {
    return 'Bạn thao tác quá nhanh hoặc yêu cầu vừa được gửi. Hãy đợi khoảng 1 phút rồi thử lại.'
  }
  if (code === 'user_already_exists' || code === 'email_exists' || message.includes('already registered') || message.includes('already been registered')) return 'Email này đã có tài khoản. Hãy đăng nhập hoặc khôi phục mật khẩu.'
  if (code === 'email_address_invalid' || message.includes('invalid email')) return 'Email chưa đúng định dạng.'
  if (message.includes('provider is not enabled') || message.includes('unsupported provider')) return 'Đăng nhập Google chưa được bật trên máy chủ. Hãy thử đăng nhập bằng email/mật khẩu.'
  return fallback
}

export default function AuthPage({
  mode,
  onModeChange,
  onBackHome,
  onBackToLogin,
  onAuthSuccess,
  initialSubView = 'auth',
  initialStatus = null,
  initialIdentifier = '',
  googleNextPath = '/',
}) {
  const auth = useAuth()
  const [subView, setSubView] = useState(initialSubView)
  const [legalTopic, setLegalTopic] = useState(null)
  const [status, setStatus] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [pendingAction, setPendingAction] = useState('')
  const submittingRef = useRef(false)

  const [loginValues, setLoginValues] = useState({
    identifier: '',
    password: '',
    rememberMe: true,
  })
  const [loginErrors, setLoginErrors] = useState({})

  const [registerValues, setRegisterValues] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  })
  const [registerErrors, setRegisterErrors] = useState({})

  const [forgotIdentifier, setForgotIdentifier] = useState('')
  const [forgotError, setForgotError] = useState('')
  const [resetValues, setResetValues] = useState({ password: '', confirmPassword: '' })
  const [resetErrors, setResetErrors] = useState({})

  const headingRef = useRef(null)
  const lastInitialStatusRef = useRef('')
  const authRef = useRef(auth)
  const onAuthSuccessRef = useRef(onAuthSuccess)
  const googleAuthRef = useRef(null)
  authRef.current = auth
  onAuthSuccessRef.current = onAuthSuccess

  useEffect(() => {
    setSubView(initialSubView)
    if (mode === 'login' && initialIdentifier) {
      setLoginValues((prev) => ({ ...prev, identifier: initialIdentifier, password: '' }))
    }
    setLoginErrors({})
    setRegisterErrors({})
    setForgotError('')
    setResetErrors({})
    headingRef.current?.focus({ preventScroll: true })
  }, [mode, initialSubView, initialIdentifier])

  const initialStatusKey = initialStatus ? `${initialStatus.type}:${initialStatus.message}` : ''
  useEffect(() => {
    if (initialStatusKey === lastInitialStatusRef.current) return
    lastInitialStatusRef.current = initialStatusKey
    if (!initialStatus) {
      setStatus(null)
      return
    }
    if (initialStatus.type === 'error' && !initialStatus.onRetry) {
      if (authRef.current.status === 'error') {
        setStatus({
          ...initialStatus,
          retryLabel: 'Thử lại xác minh',
          onRetry: async () => {
            if (submittingRef.current) return
            submittingRef.current = true
            setIsSubmitting(true)
            setStatus({ type: 'info', message: 'Đang kiểm tra lại phiên đăng nhập...' })
            try {
              const access = await authRef.current.retryVerification()
              if (access) onAuthSuccessRef.current?.(access)
            } finally {
              submittingRef.current = false
              setIsSubmitting(false)
            }
          },
        })
        return
      }
      if (String(initialStatus.message || '').toLowerCase().includes('google')) {
        setStatus({
          ...initialStatus,
          retryLabel: 'Thử lại Google',
          onRetry: () => void googleAuthRef.current?.(),
        })
        return
      }
    }
    setStatus(initialStatus)
  }, [initialStatus, initialStatusKey])

  useEffect(() => {
    const resetBusyOnPageShow = (event) => {
      if (!event.persisted) return
      submittingRef.current = false
      setIsSubmitting(false)
      setPendingAction('')
    }
    window.addEventListener('pageshow', resetBusyOnPageShow)
    return () => window.removeEventListener('pageshow', resetBusyOnPageShow)
  }, [])

  const showcase = SHOWCASE_COPY[mode] || SHOWCASE_COPY.login

  const handleTabSwitch = (nextMode) => {
    if (submittingRef.current) return
    if (nextMode === mode && subView === 'auth') return
    setSubView('auth')
    setStatus(null)
    onModeChange(nextMode, { state: null })
  }

  const handleTabKeyDown = (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      handleTabSwitch(mode === 'login' ? 'register' : 'login')
    }
  }

  const updateLoginField = (field, value) => {
    setLoginValues((prev) => ({ ...prev, [field]: value }))
    setLoginErrors((prev) => ({ ...prev, [field]: undefined }))
    setStatus(null)
  }

  const updateRegisterField = (field, value) => {
    setRegisterValues((prev) => ({ ...prev, [field]: value }))
    setRegisterErrors((prev) => ({ ...prev, [field]: undefined }))
    setStatus(null)
  }

  const performLogin = async () => {
    if (submittingRef.current) return
    const errors = validateLoginForm(loginValues)
    setLoginErrors(errors)
    if (Object.keys(errors).length > 0) {
      const firstInvalid = Object.keys(errors)[0]
      document.getElementById(`login-${firstInvalid}`)?.focus()
      return
    }
    if (!auth.isConfigured) {
      setStatus({ type: 'error', message: 'Chưa cấu hình Supabase. Hãy thiết lập frontend/.env.local theo README.md.' })
      return
    }
    submittingRef.current = true
    setIsSubmitting(true)
    setPendingAction('login')
    setStatus({ type: 'info', message: 'Đang xác minh tài khoản và quyền truy cập...' })
    try {
      await auth.signIn({ identifier: loginValues.identifier, password: loginValues.password, rememberMe: loginValues.rememberMe })
      const access = await auth.refreshAccessContext()
      setStatus({ type: 'success', message: 'Đăng nhập thành công. Đang chuyển hướng...' })
      onAuthSuccess?.(access)
    } catch (error) {
      setStatus({
        type: 'error',
        message: authErrorMessage(error, 'Không thể đăng nhập. Hãy thử lại.'),
        onRetry: isRetryableAuthError(error) ? () => void performLogin() : undefined,
      })
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
      setPendingAction('')
    }
  }

  const handleLoginSubmit = async (event) => {
    event.preventDefault()
    await performLogin()
  }

  const handleRegisterSubmit = async (event) => {
    event.preventDefault()
    if (submittingRef.current) return
    const errors = validateRegisterForm(registerValues)
    setRegisterErrors(errors)
    if (Object.keys(errors).length > 0) {
      const firstInvalid = Object.keys(errors)[0]
      document.getElementById(`register-${firstInvalid}`)?.focus()
      return
    }
    if (!auth.isConfigured) {
      setStatus({ type: 'error', message: 'Chưa cấu hình Supabase. Hãy thiết lập frontend/.env.local theo README.md.' })
      return
    }
    submittingRef.current = true
    setIsSubmitting(true)
    setPendingAction('register')
    setStatus({ type: 'info', message: 'Đang tạo tài khoản...' })
    try {
      const data = await auth.signUp(registerValues)
      const registeredEmail = registerValues.email.trim().toLowerCase()
      const hadSession = Boolean(data.hadSession ?? data.session)
      const nextStatus = {
        type: 'success',
        message: hadSession
          ? 'Tạo tài khoản thành công. Vui lòng đăng nhập để tiếp tục.'
          : 'Đã gửi đăng ký tài khoản. Nếu hệ thống yêu cầu xác minh email, hãy kiểm tra hộp thư rồi đăng nhập tại đây.',
      }
      setRegisterValues({
        fullName: '',
        email: '',
        phone: '',
        password: '',
        confirmPassword: '',
        acceptTerms: false,
      })
      setSubView('auth')
      onModeChange('login', {
        replace: true,
        state: {
          authStatus: nextStatus,
          loginIdentifier: registeredEmail,
        },
      })
    } catch (error) {
      setStatus({ type: 'error', message: authErrorMessage(error, 'Không thể tạo tài khoản. Hãy thử lại.') })
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
      setPendingAction('')
    }
  }

  const performForgot = async () => {
    if (submittingRef.current) return
    const error = validateForgotPassword(forgotIdentifier)
    setForgotError(error)
    if (error) {
      document.getElementById('forgot-identifier')?.focus()
      return
    }
    if (!auth.isConfigured) {
      setStatus({ type: 'error', message: 'Chưa cấu hình Supabase. Hãy thiết lập frontend/.env.local theo README.md.' })
      return
    }
    submittingRef.current = true
    setIsSubmitting(true)
    setPendingAction('forgot')
    setStatus({ type: 'info', message: 'Đang gửi hướng dẫn đặt lại mật khẩu...' })
    try {
      await auth.requestPasswordReset(forgotIdentifier)
      setStatus({ type: 'success', message: 'Nếu email có tài khoản, hướng dẫn đặt lại mật khẩu đã được gửi.' })
    } catch (error) {
      setStatus({
        type: 'error',
        message: authErrorMessage(error, 'Không thể gửi email khôi phục mật khẩu.'),
        onRetry: () => void performForgot(),
      })
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
      setPendingAction('')
    }
  }

  const handleForgotSubmit = async (event) => {
    event.preventDefault()
    await performForgot()
  }

  const handleResetSubmit = async (event) => {
    event.preventDefault()
    if (submittingRef.current) return
    if (auth.status !== 'authenticated') {
      setStatus({ type: 'error', message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Hãy yêu cầu một email khôi phục mới.' })
      return
    }
    const errors = {}
    if (resetValues.password.length < 8) errors.password = 'Mật khẩu cần có ít nhất 8 ký tự.'
    if (!resetValues.confirmPassword) errors.confirmPassword = 'Vui lòng xác nhận mật khẩu.'
    else if (resetValues.confirmPassword !== resetValues.password) errors.confirmPassword = 'Mật khẩu xác nhận chưa trùng khớp.'
    setResetErrors(errors)
    if (Object.keys(errors).length) return
    submittingRef.current = true
    setIsSubmitting(true)
    setPendingAction('reset')
    setStatus({ type: 'info', message: 'Đang cập nhật mật khẩu mới...' })
    try {
      await auth.updatePassword(resetValues.password)
      const access = await auth.refreshAccessContext()
      setStatus({ type: 'success', message: 'Đã cập nhật mật khẩu. Đang chuyển hướng...' })
      onAuthSuccess?.(access)
    } catch (error) {
      setStatus({ type: 'error', message: authErrorMessage(error, 'Không thể cập nhật mật khẩu. Hãy mở lại liên kết khôi phục mới nhất.') })
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
      setPendingAction('')
    }
  }

  const handleGoogleAuth = async () => {
    if (submittingRef.current) return
    if (!auth.isConfigured) {
      setStatus({ type: 'error', message: 'Chưa cấu hình Supabase và Google OAuth.' })
      return
    }
    submittingRef.current = true
    setIsSubmitting(true)
    setPendingAction('google')
    setStatus({ type: 'info', message: 'Đang chuyển hướng tới Google để xác thực...' })
    try {
      await auth.signInWithGoogle(googleNextPath)
    } catch (error) {
      submittingRef.current = false
      setIsSubmitting(false)
      setPendingAction('')
      setStatus({
        type: 'error',
        message: authErrorMessage(error, 'Không thể bắt đầu đăng nhập Google.'),
        onRetry: () => void handleGoogleAuth(),
        retryLabel: 'Thử lại Google',
      })
    }
  }
  googleAuthRef.current = handleGoogleAuth

  const configurationStatus = auth.isConfigured ? null : {
    type: 'error',
    message: 'Xác thực chưa được cấu hình. Thiết lập Supabase trong frontend/.env.local để bật biểu mẫu.',
  }

  return (
    <div className="auth-page">
      <div className="auth-page__backdrop" aria-hidden="true" />

      <header className="auth-topbar">
        <button type="button" className="auth-back-btn" onClick={onBackHome}>
          <Home size={16} aria-hidden="true" />
          <span>Đến trang chủ</span>
        </button>
      </header>

      <main id="main-content" className="auth-main">
        <section
          className={`auth-card auth-card--${mode}`}
          aria-labelledby="auth-heading"
        >
          <div className="auth-showcase">
            <SparkleStar className="auth-sparkle auth-sparkle--one" />
            <SparkleStar className="auth-sparkle auth-sparkle--two" />
            <SparkleStar className="auth-sparkle auth-sparkle--three" />

            <div className="auth-showcase__header">
              <button
                type="button"
                className="auth-showcase__logo-btn"
                onClick={onBackHome}
                aria-label="T-clothes — Về trang chủ"
              >
                <BrandLogoWordmark showTagline />
              </button>

              <div className="auth-showcase__copy" key={mode}>
                <h2>{showcase.title}</h2>
                <p>{showcase.description}</p>
                <span className="auth-showcase__accent-bar" aria-hidden="true" />
              </div>
            </div>

            <div className="auth-showcase__visual">
              <img
                key={showcase.image}
                src={showcase.image}
                alt={showcase.imageAlt}
                className="auth-showcase__image"
              />
              <ShowcaseWaves mode={mode} />
            </div>
          </div>

          <div className="auth-panel">
            {subView === 'auth' && <div
              className="auth-tabs"
              role="tablist"
              aria-label="Chọn đăng nhập hoặc đăng ký"
              onKeyDown={handleTabKeyDown}
            >
              <button
                type="button"
                role="tab"
                id="tab-login"
                aria-selected={mode === 'login'}
                aria-controls="panel-login"
                tabIndex={mode === 'login' ? 0 : -1}
                className={`auth-tab ${mode === 'login' ? 'is-active' : ''}`}
                disabled={isSubmitting}
                onClick={() => handleTabSwitch('login')}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                role="tab"
                id="tab-register"
                aria-selected={mode === 'register'}
                aria-controls="panel-register"
                tabIndex={mode === 'register' ? 0 : -1}
                className={`auth-tab ${mode === 'register' ? 'is-active' : ''}`}
                disabled={isSubmitting}
                onClick={() => handleTabSwitch('register')}
              >
                Đăng ký
              </button>
            </div>}

            {subView === 'forgot' ? (
              <div className="auth-panel__body">
                <button
                  type="button"
                  className="auth-inline-back"
                  onClick={() => {
                    if (onBackToLogin) onBackToLogin()
                    else setSubView('auth')
                    setStatus(null)
                    setForgotError('')
                  }}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>Quay lại đăng nhập</span>
                </button>

                <h1 id="auth-heading" ref={headingRef} tabIndex={-1} className="auth-title">
                  Quên mật khẩu?
                </h1>
                <p className="auth-subtitle">
                  Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.
                </p>

                <form className="auth-form" onSubmit={handleForgotSubmit} noValidate>
                  <AuthField
                    id="forgot-identifier"
                    name="email"
                    label="Email"
                    placeholder="email@example.com"
                    autoComplete="email"
                    icon={Mail}
                    value={forgotIdentifier}
                    onChange={(event) => {
                      setForgotIdentifier(event.target.value)
                      setForgotError('')
                      setStatus(null)
                    }}
                    error={forgotError}
                    required
                    disabled={!auth.isConfigured || isSubmitting}
                  />

                  <AuthStatusBanner status={configurationStatus} retryDisabled={isSubmitting} />
                  <AuthStatusBanner status={status} retryDisabled={isSubmitting} />

                  <button type="submit" className="auth-submit-btn" disabled={!auth.isConfigured || isSubmitting} aria-busy={pendingAction === 'forgot' ? 'true' : undefined}>
                    {pendingAction === 'forgot' ? (
                      <><LoaderCircle size={17} className="auth-inline-spinner" aria-hidden="true" /><span>Đang gửi hướng dẫn...</span></>
                    ) : 'Gửi hướng dẫn đặt lại'}
                  </button>
                </form>
              </div>
            ) : subView === 'reset' ? (
              <div className="auth-panel__body">
                <button type="button" className="auth-inline-back" onClick={onBackHome}>
                  <Home size={15} aria-hidden="true" /><span>Đến trang chủ</span>
                </button>
                <h1 id="auth-heading" ref={headingRef} tabIndex={-1} className="auth-title">Đặt lại mật khẩu</h1>
                <p className="auth-subtitle">Chọn mật khẩu mới cho tài khoản T-clothes của bạn.</p>
                <form className="auth-form" onSubmit={handleResetSubmit} noValidate>
                  <AuthField id="reset-password" name="password" type="password" label="Mật khẩu mới" placeholder="Ít nhất 8 ký tự" autoComplete="new-password" icon={Lock} value={resetValues.password} onChange={(event) => { setResetValues((current) => ({ ...current, password: event.target.value })); setResetErrors((current) => ({ ...current, password: undefined })); setStatus(null) }} error={resetErrors.password} required disabled={!auth.isConfigured || isSubmitting} />
                  <AuthField id="reset-confirm-password" name="confirmPassword" type="password" label="Xác nhận mật khẩu mới" placeholder="Nhập lại mật khẩu mới" autoComplete="new-password" icon={Lock} value={resetValues.confirmPassword} onChange={(event) => { setResetValues((current) => ({ ...current, confirmPassword: event.target.value })); setResetErrors((current) => ({ ...current, confirmPassword: undefined })); setStatus(null) }} error={resetErrors.confirmPassword} required disabled={!auth.isConfigured || isSubmitting} />
                  {auth.status !== 'authenticated' && <p className="auth-reset-note">{auth.status === 'loading' ? 'Đang xác minh liên kết khôi phục…' : 'Mở trang này từ liên kết trong email khôi phục gần nhất.'}</p>}
                  <AuthStatusBanner status={configurationStatus} retryDisabled={isSubmitting} />
                  <AuthStatusBanner status={status} retryDisabled={isSubmitting} />
                  <button type="submit" className="auth-submit-btn" disabled={!auth.isConfigured || auth.status !== 'authenticated' || isSubmitting} aria-busy={pendingAction === 'reset' ? 'true' : undefined}>
                    {pendingAction === 'reset' ? (
                      <><LoaderCircle size={17} className="auth-inline-spinner" aria-hidden="true" /><span>Đang cập nhật mật khẩu...</span></>
                    ) : 'Cập nhật mật khẩu'}
                  </button>
                </form>
              </div>
            ) : mode === 'login' ? (
              <div
                id="panel-login"
                role="tabpanel"
                aria-labelledby="tab-login"
                className="auth-panel__body"
              >
                <h1 id="auth-heading" ref={headingRef} tabIndex={-1} className="auth-title">
                  Chào mừng trở lại!
                </h1>
                <p className="auth-subtitle">
                  Đăng nhập để tiếp tục mua sắm tại T-clothes
                </p>

                <form className="auth-form" onSubmit={handleLoginSubmit} noValidate>
                  <AuthField
                    id="login-identifier"
                    name="identifier"
                    label="Email hoặc tên đăng nhập"
                    placeholder="Email hoặc tên đăng nhập"
                    autoComplete="username"
                    icon={UserRound}
                    value={loginValues.identifier}
                    onChange={(event) => updateLoginField('identifier', event.target.value)}
                    error={loginErrors.identifier}
                    required
                    disabled={!auth.isConfigured || isSubmitting}
                  />

                  <AuthField
                    id="login-password"
                    name="password"
                    type="password"
                    label="Mật khẩu"
                    placeholder="Mật khẩu"
                    autoComplete="current-password"
                    icon={Lock}
                    value={loginValues.password}
                    onChange={(event) => updateLoginField('password', event.target.value)}
                    error={loginErrors.password}
                    required
                    disabled={!auth.isConfigured || isSubmitting}
                  />

                  <div className="auth-options-row">
                    <label className="auth-checkbox" htmlFor="login-remember">
                      <input
                        id="login-remember"
                        type="checkbox"
                        checked={loginValues.rememberMe}
                        disabled={!auth.isConfigured || isSubmitting}
                        onChange={(event) => updateLoginField('rememberMe', event.target.checked)}
                      />
                      <span className="auth-checkbox__box" aria-hidden="true">
                        <Check size={12} strokeWidth={3} />
                      </span>
                      <span>Ghi nhớ đăng nhập</span>
                    </label>

                    <button
                      type="button"
                      className="auth-text-btn"
                      onClick={() => {
                        setSubView('forgot')
                        setStatus(null)
                      }}
                    >
                      Quên mật khẩu?
                    </button>
                  </div>

                  <AuthStatusBanner status={status} retryDisabled={isSubmitting} />
                  <AuthStatusBanner status={configurationStatus} retryDisabled={isSubmitting} />

                  <button type="submit" className="auth-submit-btn" disabled={!auth.isConfigured || isSubmitting} aria-busy={pendingAction === 'login' ? 'true' : undefined}>
                    {pendingAction === 'login' ? (
                      <><LoaderCircle size={17} className="auth-inline-spinner" aria-hidden="true" /><span>Đang xác minh...</span></>
                    ) : 'Đăng nhập'}
                  </button>
                </form>

                <GoogleAuthSection
                  label="Hoặc đăng nhập bằng"
                  onGoogleClick={handleGoogleAuth}
                  disabled={!auth.isConfigured || isSubmitting}
                  isPending={pendingAction === 'google'}
                />

                <p className="auth-switch-note">
                  Chưa có tài khoản?{' '}
                  <button
                    type="button"
                    className="auth-text-btn"
                    onClick={() => handleTabSwitch('register')}
                  >
                    Đăng ký ngay
                  </button>
                </p>
              </div>
            ) : (
              <div
                id="panel-register"
                role="tabpanel"
                aria-labelledby="tab-register"
                className="auth-panel__body"
              >
                <h1 id="auth-heading" ref={headingRef} tabIndex={-1} className="auth-title">
                  Tạo tài khoản mới
                </h1>
                <p className="auth-subtitle">
                  Chỉ vài bước đơn giản để trở thành thành viên T-clothes
                </p>

                <form className="auth-form auth-form--register" onSubmit={handleRegisterSubmit} noValidate>
                  <AuthField
                    id="register-fullName"
                    name="fullName"
                    label="Họ và tên"
                    placeholder="Họ và tên"
                    autoComplete="name"
                    icon={UserRound}
                    value={registerValues.fullName}
                    onChange={(event) => updateRegisterField('fullName', event.target.value)}
                    error={registerErrors.fullName}
                    required
                    disabled={!auth.isConfigured || isSubmitting}
                  />

                  <AuthField
                    id="register-email"
                    name="email"
                    type="email"
                    label="Email"
                    placeholder="Email"
                    autoComplete="email"
                    icon={Mail}
                    value={registerValues.email}
                    onChange={(event) => updateRegisterField('email', event.target.value)}
                    error={registerErrors.email}
                    required
                    disabled={!auth.isConfigured || isSubmitting}
                  />

                  <AuthField
                    id="register-phone"
                    name="phone"
                    type="tel"
                    label="Số điện thoại (tùy chọn)"
                    placeholder="Số điện thoại (tùy chọn)"
                    autoComplete="tel"
                    icon={Phone}
                    value={registerValues.phone}
                    onChange={(event) => updateRegisterField('phone', event.target.value)}
                    error={registerErrors.phone}
                    disabled={!auth.isConfigured || isSubmitting}
                  />

                  <AuthField
                    id="register-password"
                    name="password"
                    type="password"
                    label="Mật khẩu"
                    placeholder="Mật khẩu"
                    autoComplete="new-password"
                    icon={Lock}
                    value={registerValues.password}
                    onChange={(event) => updateRegisterField('password', event.target.value)}
                    error={registerErrors.password}
                    required
                    disabled={!auth.isConfigured || isSubmitting}
                  />

                  <AuthField
                    id="register-confirmPassword"
                    name="confirmPassword"
                    type="password"
                    label="Xác nhận mật khẩu"
                    placeholder="Xác nhận mật khẩu"
                    autoComplete="new-password"
                    icon={Lock}
                    value={registerValues.confirmPassword}
                    onChange={(event) => updateRegisterField('confirmPassword', event.target.value)}
                    error={registerErrors.confirmPassword}
                    required
                    disabled={!auth.isConfigured || isSubmitting}
                  />

                  <div className="auth-terms-block">
                    <div className="auth-checkbox auth-checkbox--terms">
                      <label className="auth-checkbox__control" htmlFor="register-acceptTerms">
                        <input
                          id="register-acceptTerms"
                          type="checkbox"
                          checked={registerValues.acceptTerms}
                          disabled={!auth.isConfigured || isSubmitting}
                          aria-label="Tôi đồng ý với Điều khoản sử dụng và Chính sách bảo mật của T-clothes"
                          aria-invalid={Boolean(registerErrors.acceptTerms)}
                          aria-describedby={registerErrors.acceptTerms ? 'register-terms-error' : undefined}
                          onChange={(event) => updateRegisterField('acceptTerms', event.target.checked)}
                        />
                        <span className="auth-checkbox__box" aria-hidden="true">
                          <Check size={12} strokeWidth={3} />
                        </span>
                      </label>
                      <span className="auth-checkbox__text">
                        <label htmlFor="register-acceptTerms">Tôi đồng ý với </label>
                        <button
                          type="button"
                          className="auth-inline-link"
                          onClick={() => setLegalTopic('terms')}
                        >
                          Điều khoản sử dụng
                        </button>
                        {' và '}
                        <button
                          type="button"
                          className="auth-inline-link"
                          onClick={() => setLegalTopic('privacy')}
                        >
                          Chính sách bảo mật
                        </button>
                        <label htmlFor="register-acceptTerms"> của T-clothes</label>
                      </span>
                    </div>
                    {registerErrors.acceptTerms && (
                      <p id="register-terms-error" className="auth-field__error" role="alert">
                        <AlertCircle size={14} aria-hidden="true" />
                        <span>{registerErrors.acceptTerms}</span>
                      </p>
                    )}
                  </div>

                  <AuthStatusBanner status={status} retryDisabled={isSubmitting} />
                  <AuthStatusBanner status={configurationStatus} retryDisabled={isSubmitting} />

                  <button type="submit" className="auth-submit-btn" disabled={!auth.isConfigured || isSubmitting} aria-busy={pendingAction === 'register' ? 'true' : undefined}>
                    {pendingAction === 'register' ? (
                      <><LoaderCircle size={17} className="auth-inline-spinner" aria-hidden="true" /><span>Đang tạo tài khoản...</span></>
                    ) : 'Đăng ký'}
                  </button>
                </form>

                <GoogleAuthSection
                  label="Hoặc đăng ký bằng"
                  onGoogleClick={handleGoogleAuth}
                  disabled={!auth.isConfigured || isSubmitting}
                  isPending={pendingAction === 'google'}
                />

                <p className="auth-switch-note">
                  Đã có tài khoản?{' '}
                  <button
                    type="button"
                    className="auth-text-btn"
                    onClick={() => handleTabSwitch('login')}
                  >
                    Đăng nhập ngay
                  </button>
                </p>
              </div>
            )}
          </div>
        </section>
      </main>

      <LegalNoticeDialog topic={legalTopic} onClose={() => setLegalTopic(null)} />
    </div>
  )
}
