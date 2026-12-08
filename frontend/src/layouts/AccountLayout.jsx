import { NavLink, Outlet, useNavigate } from 'react-router'
import { ArrowLeft, LogOut } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { ACCOUNT_NAVIGATION, ROLE_LABEL } from '../auth/permissions'
import { BrandLogoWordmark } from '../components/BrandMark'

export default function AccountLayout() {
  const auth = useAuth()
  const navigate = useNavigate()
  const items = ACCOUNT_NAVIGATION.filter((item) => auth.hasPermission(item.permission))

  const handleSignOut = async () => {
    const signOutPromise = auth.signOut()
    navigate('/', { replace: true })
    await signOutPromise
  }

  return (
    <div className="account-shell">
      <header className="account-header">
        <NavLink to="/" aria-label="T-clothes — về cửa hàng"><BrandLogoWordmark className="account-header__brand" /></NavLink>
        <span className="account-header__role">{ROLE_LABEL[auth.role]}</span>
        <button type="button" className="workspace-signout" onClick={handleSignOut}><LogOut size={16} aria-hidden="true" /><span>Đăng xuất</span></button>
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
