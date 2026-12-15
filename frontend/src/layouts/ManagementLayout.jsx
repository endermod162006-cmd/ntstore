import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { ArrowLeft, LogOut, Menu, ShieldCheck, Store, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { MANAGEMENT_NAVIGATION } from '../auth/permissions'
import { BrandLogoWordmark } from '../components/BrandMark'
import { RoleBadge } from '../components/RoleBadge'

export default function ManagementLayout() {
  const auth = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const items = MANAGEMENT_NAVIGATION.filter((item) => auth.hasPermission(item.permission))

  const handleSignOut = async () => {
    if (auth.isSigningOut) return
    setMobileOpen(false)
    await auth.signOut({ redirectTo: '/' })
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
          <div className="workspace-header__identity">
            <span className="workspace-header__eyebrow">
              T-clothes{auth.branchName ? ` · Chi nhánh ${auth.branchName}` : auth.role === 'OWNER' ? ' · Toàn hệ thống' : ''}
            </span>
            <RoleBadge
              role={auth.role}
              branchName={auth.branchName}
              needsBranchAssignment={auth.needsBranchAssignment}
            />
          </div>
          <div className="workspace-user">
            <span className="workspace-user__avatar" aria-hidden="true"><ShieldCheck size={18} /></span>
            <span className="workspace-user__details"><strong>{auth.profile?.fullName || auth.user?.email}</strong><small>{auth.user?.email}</small></span>
            <button
              type="button"
              className="workspace-signout"
              onClick={handleSignOut}
              disabled={auth.isSigningOut}
              aria-busy={auth.isSigningOut ? 'true' : undefined}
            >
              <LogOut size={16} aria-hidden="true" />
              <span>{auth.isSigningOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
            </button>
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
