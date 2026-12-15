import { useState } from 'react'
import { LoaderCircle, LogOut, RefreshCw } from 'lucide-react'
import { Link, Navigate, useLocation } from 'react-router'
import { BrandLogoWordmark } from '../components/BrandMark'
import { useAuth } from './AuthProvider'
import { PERMISSION, roleHomeFromPermissions, safeInternalPath } from './permissions'

function RouteMessage({ title, message, action, badge = 'T-clothes', role = 'status', isLoading = false }) {
  return (
    <main className={`route-state ${isLoading ? 'route-state--loading' : ''} page-container`} id="main-content">
      <div className="route-state__card" role={role} aria-live={role === 'alert' ? 'assertive' : 'polite'} aria-busy={isLoading ? 'true' : undefined}>
        <BrandLogoWordmark className="route-state__brand" />
        <span className="route-state__eyebrow">{badge}</span>
        {isLoading && (
          <div className="route-state__spinner-wrap" aria-hidden="true">
            <LoaderCircle size={24} className="route-state__spinner" />
          </div>
        )}
        <h1>{title}</h1>
        <p>{message}</p>
        {action && <div className="route-state__actions">{action}</div>}
      </div>
    </main>
  )
}

export function AuthLoadingState({
  title = 'Đang kiểm tra phiên đăng nhập',
  message = 'Vui lòng đợi trong khi T-clothes xác minh tài khoản và quyền truy cập.',
}) {
  return <RouteMessage title={title} message={message} isLoading role="status" />
}

export function SetupRequiredState() {
  return (
    <RouteMessage
      title="Tính năng tài khoản cần Supabase"
      message="Bạn vẫn có thể xem catalog mẫu và dùng giỏ Guest trên local. Đăng nhập, đặt hàng, tài khoản và quản trị cần cấu hình Supabase cùng migrations; Vercel chỉ cần khi triển khai website."
      action={<Link className="button button--primary" to="/">Tiếp tục xem cửa hàng</Link>}
    />
  )
}

export function AccessDeniedState({
  title = 'Bạn chưa được cấp quyền',
  message = 'Tài khoản hiện tại không có quyền mở nội dung này.',
  homePath = '/',
  homeLabel = 'Về trang chủ',
  onRetry = null,
  isRetrying = false,
  onSignOut = null,
  isSigningOut = false,
}) {
  return (
    <RouteMessage
      title={title}
      message={message}
      role="alert"
      action={(
        <>
          <Link className="button button--primary" to={homePath}>{homeLabel}</Link>
          {homePath !== '/' && <Link className="button button--outline" to="/">Về trang chủ</Link>}
          {onRetry && (
            <button type="button" className="button button--outline" onClick={onRetry} disabled={isRetrying}>
              <RefreshCw size={15} aria-hidden="true" />
              <span>{isRetrying ? 'Đang thử lại...' : 'Thử lại'}</span>
            </button>
          )}
          {onSignOut && (
            <button type="button" className="button button--outline" onClick={onSignOut} disabled={isSigningOut}>
              <LogOut size={15} aria-hidden="true" />
              <span>{isSigningOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
            </button>
          )}
        </>
      )}
    />
  )
}

export function ProtectedRoute({ permission, children }) {
  const auth = useAuth()
  const location = useLocation()
  const [retrying, setRetrying] = useState(false)

  const handleRetry = async () => {
    if (retrying) return
    setRetrying(true)
    try {
      await auth.retryVerification()
    } finally {
      setRetrying(false)
    }
  }

  const handleSignOut = async () => {
    await auth.signOut({ redirectTo: '/dang-nhap' })
  }

  if (auth.status === 'unconfigured') return <SetupRequiredState />
  if (auth.isSigningOut) {
    return (
      <AuthLoadingState
        title="Đang đăng xuất"
        message="Đang xóa phiên làm việc và đưa bạn về cửa hàng..."
      />
    )
  }
  if (auth.status === 'loading') return <AuthLoadingState />
  if (auth.status === 'anonymous') {
    const next = safeInternalPath(`${location.pathname}${location.search}${location.hash}`, '/')
    return <Navigate to={`/dang-nhap?next=${encodeURIComponent(next)}`} replace />
  }
  if (auth.status === 'inactive') {
    return (
      <AccessDeniedState
        title="Tài khoản chưa được kích hoạt"
        message={auth.authError || 'Vui lòng liên hệ chủ cửa hàng để được hỗ trợ.'}
        onSignOut={handleSignOut}
        isSigningOut={auth.isSigningOut}
      />
    )
  }
  if (auth.status === 'error') {
    return (
      <AccessDeniedState
        title="Không thể xác minh tài khoản"
        message={auth.authError || 'Hãy thử lại hoặc đăng nhập lại.'}
        onRetry={handleRetry}
        isRetrying={retrying}
        onSignOut={handleSignOut}
        isSigningOut={auth.isSigningOut}
      />
    )
  }
  if (permission && !auth.hasPermission(permission)) {
    const homePath = roleHomeFromPermissions(auth.permissions)
    const homeLabel = auth.hasPermission(PERMISSION.managementAccess)
      ? 'Về khu vực quản lý'
      : auth.hasPermission(PERMISSION.accountAccess)
        ? 'Về tài khoản'
        : 'Về trang chủ'
    return <AccessDeniedState homePath={homePath} homeLabel={homeLabel} />
  }
  return children
}
