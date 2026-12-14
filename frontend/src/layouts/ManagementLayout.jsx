import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { ArrowLeft, LogOut, Menu, ShieldCheck, Store, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { MANAGEMENT_NAVIGATION, ROLE_LABEL } from '../auth/permissions'
import { BrandLogoWordmark } from '../components/BrandMark'

export default function ManagementLayout() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const items = MANAGEMENT_NAVIGATION.filter((item) => auth.hasPermission(item.permission))

  const handleSignOut = async () => {
    const signOutPromise = auth.signOut()
    navigate('/', { replace: true })
    await signOutPromise
  }

  return (
    <div className="workspace-shell">
      <button type="button" className="workspace-mobile-toggle" aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'} onClick={() => setMobileOpen((open) => !open)}>
        {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
      </button>
      {mobileOpen && <button type="button" className="workspace-scrim" aria-label="Đóng menu" onClick={() => setMobileOpen(false)} />}

      <aside className={`workspace-sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <NavLink to="/" className="workspace-brand" aria-label="T-clothes — về cửa hàng" onClick={() => setMobileOpen(false)}>
          <BrandLogoWordmark />
        </NavLink>
        <div className="workspace-store-label"><Store size={16} aria-hidden="true" /><span>Khu vực quản lý</span></div>
        <nav className="workspace-nav" aria-label="Điều hướng quản lý">
          {items.map((item) => (
            <NavLink key={item.path} to={item.path} end={item.path === '/management'} onClick={() => setMobileOpen(false)} className={({ isActive }) => `workspace-nav__link ${isActive ? 'is-active' : ''}`}>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <NavLink to="/" className="workspace-back-link" onClick={() => setMobileOpen(false)}><ArrowLeft size={16} aria-hidden="true" /> Về cửa hàng</NavLink>
      </aside>

      <div className="workspace-main">
        <header className="workspace-header">
          <div>
            <span className="workspace-header__eyebrow">
              T-clothes{auth.branchName ? ` · Chi nhánh ${auth.branchName}` : auth.role === 'OWNER' ? ' · Toàn hệ thống' : ''}
            </span>
            <strong>{ROLE_LABEL[auth.role] || 'Tài khoản'}</strong>
          </div>
          <div className="workspace-user">
            <span className="workspace-user__avatar" aria-hidden="true"><ShieldCheck size={18} /></span>
            <span className="workspace-user__details"><strong>{auth.profile?.fullName || auth.user?.email}</strong><small>{auth.user?.email}</small></span>
            <button type="button" className="workspace-signout" onClick={handleSignOut}><LogOut size={16} aria-hidden="true" /><span>Đăng xuất</span></button>
          </div>
        </header>
        <main className="workspace-content" id="main-content">
          {auth.needsBranchAssignment && (
            <div className="workspace-notice workspace-notice--warning" role="status">
              Tài khoản của bạn chưa được Chủ cửa hàng phân công chi nhánh làm việc. Các nghiệp vụ bán hàng, tồn kho và phê duyệt sẽ được mở sau khi OWNER phân công chi nhánh.
            </div>
          )}
          {!auth.needsBranchAssignment && auth.branchId && auth.branchActive === false && (
            <div className="workspace-notice workspace-notice--warning" role="status">
              Chi nhánh {auth.branchName} đang tạm ngừng hoạt động. Vui lòng liên hệ Chủ cửa hàng để được kích hoạt lại hoặc chuyển chi nhánh.
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  )
}
