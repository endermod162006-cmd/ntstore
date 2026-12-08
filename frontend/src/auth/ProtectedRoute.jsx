import { Navigate, useLocation } from 'react-router'
import { useAuth } from './AuthProvider'
import { safeInternalPath } from './permissions'

function RouteMessage({ title, message, action }) {
  return (
    <main className="route-state page-container" id="main-content">
      <span className="route-state__eyebrow">T-clothes</span>
      <h1>{title}</h1>
      <p>{message}</p>
      {action}
    </main>
  )
}

export function AuthLoadingState() {
  return <RouteMessage title="Đang kiểm tra phiên đăng nhập" message="Vui lòng đợi trong khi T-clothes xác minh tài khoản và quyền truy cập." />
}

export function SetupRequiredState() {
  return <RouteMessage title="Tính năng tài khoản cần Supabase" message="Bạn vẫn có thể xem catalog mẫu và dùng giỏ Guest trên local. Đăng nhập, đặt hàng, tài khoản và quản trị cần cấu hình Supabase cùng migrations; Vercel chỉ cần khi triển khai website." action={<a className="button button--primary" href="/">Tiếp tục xem cửa hàng</a>} />
}

export function AccessDeniedState({ title = 'Bạn chưa được cấp quyền', message = 'Tài khoản hiện tại không có quyền mở nội dung này.' }) {
  return <RouteMessage title={title} message={message} action={<a className="button button--primary" href="/">Về trang chủ</a>} />
}

export function ProtectedRoute({ permission, children }) {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'unconfigured') return <SetupRequiredState />
  if (auth.status === 'loading') return <AuthLoadingState />
  if (auth.status === 'anonymous') {
    const next = safeInternalPath(`${location.pathname}${location.search}${location.hash}`, '/')
    return <Navigate to={`/dang-nhap?next=${encodeURIComponent(next)}`} replace />
  }
  if (auth.status === 'inactive') {
    return <AccessDeniedState title="Tài khoản chưa được kích hoạt" message={auth.authError || 'Vui lòng liên hệ chủ cửa hàng để được hỗ trợ.'} />
  }
  if (auth.status === 'error') {
    return <AccessDeniedState title="Không thể xác minh tài khoản" message={auth.authError || 'Hãy thử tải lại trang hoặc đăng nhập lại.'} />
  }
  if (permission && !auth.hasPermission(permission)) return <AccessDeniedState />
  return children
}
