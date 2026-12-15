import { NavLink, Outlet } from 'react-router'
import { ArrowLeft, LogOut, UserRound } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { ACCOUNT_NAVIGATION } from '../auth/permissions'
import { BrandLogoWordmark } from '../components/BrandMark'
import { RoleBadge } from '../components/RoleBadge'

export default function AccountLayout() {
  const auth = useAuth()
  const items = ACCOUNT_NAVIGATION.filter((item) => auth.hasPermission(item.permission))

  const handleSignOut = async () => {
    if (auth.isSigningOut) return
    await auth.signOut({ redirectTo: '/' })
  }

  return (
    <div className="account-shell">
      <header className="account-header">
        <NavLink to="/" aria-label="T-clothes — về cửa hàng"><BrandLogoWordmark className="account-header__brand" /></NavLink>
        <div className="account-header__actions">
          <div className="account-header__identity">
            <span className="account-header__avatar" aria-hidden="true"><UserRound size={16} /></span>
            <RoleBadge
              role={auth.role}
              branchName={auth.branchName}
              needsBranchAssignment={auth.needsBranchAssignment}
            />
          </div>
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
      <div className="account-body page-container">
        <aside className="account-sidebar">
          <h1>Tài khoản của tôi</h1>
          <p>{auth.profile?.fullName || auth.user?.email}</p>
          <nav aria-label="Điều hướng tài khoản">
            <NavLink to="/account" end className={({ isActive }) => `account-nav__link ${isActive ? 'is-active' : ''}`}>Tổng quan</NavLink>
            {items.map((item) => <NavLink key={item.path} to={item.path} className={({ isActive }) => `account-nav__link ${isActive ? 'is-active' : ''}`}>{item.label}</NavLink>)}
          </nav>
          <NavLink to="/" className="workspace-back-link"><ArrowLeft size={16} aria-hidden="true" /> Tiếp tục mua sắm</NavLink>
        </aside>
        <main className="account-content" id="main-content"><Outlet /></main>
      </div>
    </div>
  )
}
