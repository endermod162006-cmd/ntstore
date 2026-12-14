import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ArrowRight, Building2, Heart, LoaderCircle, Lock, Mail, Phone, ShieldCheck, Store, Trash2, UserRound } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { ACCOUNT_NAVIGATION, MANAGEMENT_NAVIGATION, ROLE_LABEL } from '../auth/permissions'
import { AuthField } from '../components/AuthField'
import { isValidPhone, validateStaffForm } from '../utils/authValidation'
import { AddressBookPage, CategoriesManager, CheckoutPage, InventoryManager, OrdersPage, ProductsManager } from './CommercePages'
import { ApprovalQueuePage, BranchManagementPage, PosCounterPage, RevenueReportPage } from './BranchOperationsPages'
import { loadFavoriteProducts, setFavorite } from '../services/storefrontService'
import { formatPrice } from '../data/products'
import {
  assignStaffBranchRole,
  deleteBanner,
  deletePromotion,
  listAuditLogs,
  listBanners,
  listManagedStaff,
  listPromotions,
  listStoreBranches,
  loadStoreSettings,
  saveBanner,
  savePromotion,
  saveStoreSettings,
  setManagedStaffActive,
  updateManagedStaff,
} from '../services/managementService'

function WorkspaceCard({ title, value, description, icon: Icon = ShieldCheck }) {
  return <article className="workspace-card"><span className="workspace-card__icon"><Icon size={20} aria-hidden="true" /></span><h3>{title}</h3><strong>{value}</strong><p>{description}</p></article>
}

function ManagementDashboard() {
  const auth = useAuth()
  const navItems = MANAGEMENT_NAVIGATION.filter((item) => auth.hasPermission(item.permission))
  const isOwner = auth.role === 'OWNER'
  const branchSummary = isOwner
    ? 'Toàn bộ chi nhánh'
    : (auth.branchName ? `${auth.branchName}${auth.branchCode ? ` (${auth.branchCode})` : ''}` : 'Chưa phân công chi nhánh')
  return (
    <section className="workspace-page">
      <span className="workspace-kicker">{isOwner ? 'Bảng điều khiển chủ cửa hàng' : ROLE_LABEL[auth.role] || 'Khu vực quản trị'}</span>
      <h1>{isOwner ? 'Tổng quan hệ thống T-clothes' : 'Tổng quan công việc'}</h1>
      <p className="workspace-lead">Xin chào {auth.profile?.fullName || auth.user?.email}. Menu bên trái chỉ hiển thị chức năng nằm trong quyền và phạm vi chi nhánh được máy chủ cấp.</p>
      <div className="workspace-card-grid">
        <WorkspaceCard title="Vai trò" value={ROLE_LABEL[auth.role]} description="Đọc trực tiếp từ cơ sở dữ liệu RBAC." />
        <WorkspaceCard
          title="Chi nhánh phụ trách"
          value={branchSummary}
          description={isOwner ? `Cửa hàng: ${auth.storeId}` : (auth.needsBranchAssignment ? 'Cần OWNER phân công trước khi thao tác nghiệp vụ.' : 'Giới hạn dữ liệu theo chi nhánh phía server.')}
          icon={Building2}
        />
        <WorkspaceCard title="Quyền đang có" value={auth.permissions.length} description="Quyền thực tế sau khi kiểm tra chi nhánh." icon={ShieldCheck} />
      </div>
      <section className="workspace-section"><h2>Chức năng theo quyền</h2><div className="workspace-link-grid">{navItems.filter((item) => item.path !== '/management').map((item) => <Link className="workspace-link-card" to={item.path} key={item.path}><span>{item.label}</span><ArrowRight size={16} aria-hidden="true" /></Link>)}</div></section>
      <p className="workspace-notice">Hệ thống áp dụng phân quyền theo chi nhánh, tách giao dịch tại quầy (chờ duyệt) với đơn online COD, và kiểm tra quyền/khóa nguyên tử tại Supabase.</p>
    </section>
  )
}

export function AccountDashboard() {
  const auth = useAuth()
  const items = ACCOUNT_NAVIGATION.filter((item) => auth.hasPermission(item.permission))
  return (
    <section className="workspace-page">
      <span className="workspace-kicker">Tài khoản T-clothes</span>
      <h1>Xin chào {auth.profile?.fullName || auth.user?.email}</h1>
      <p className="workspace-lead">Tài khoản đang dùng vai trò {ROLE_LABEL[auth.role]}. Hồ sơ và quyền được tải từ Supabase sau mỗi lần đăng nhập.</p>
      <div className="workspace-card-grid"><WorkspaceCard title="Email đăng nhập" value={auth.user?.email || 'Chưa có email'} description="Email do Supabase Auth xác thực." icon={Mail} /><WorkspaceCard title="Vai trò" value={ROLE_LABEL[auth.role]} description="Vai trò không thể tự thay đổi từ trình duyệt." icon={UserRound} /></div>
      <section className="workspace-section"><h2>Tài khoản</h2><div className="workspace-link-grid">{items.map((item) => <Link className="workspace-link-card" to={item.path} key={item.path}><span>{item.label}</span><ArrowRight size={16} aria-hidden="true" /></Link>)}</div></section>
      <p className="workspace-notice">Hồ sơ, địa chỉ, yêu thích, đơn hàng, checkout COD và tin nhắn đã có màn hình. Các thao tác dữ liệu cần Supabase được cấu hình.</p>
    </section>
  )
}

function ProfileEditor() {
  const auth = useAuth()
  const [values, setValues] = useState({ fullName: auth.profile?.fullName || '', phone: auth.profile?.phone || '' })
  const [status, setStatus] = useState(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => setValues({ fullName: auth.profile?.fullName || '', phone: auth.profile?.phone || '' }), [auth.profile?.fullName, auth.profile?.phone])

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (values.fullName.trim().length < 2 || values.fullName.trim().length > 120) {
      setStatus({ type: 'error', message: 'Họ tên cần có từ 2 đến 120 ký tự.' })
      return
    }
    if (values.phone.trim() && !isValidPhone(values.phone)) {
      setStatus({ type: 'error', message: 'Số điện thoại cần theo định dạng Việt Nam (ví dụ: 0912345678).' })
      return
    }
    setSaving(true)
    setStatus(null)
    try {
      await auth.updateProfile(values)
      setStatus({ type: 'success', message: 'Đã cập nhật thông tin cá nhân.' })
    } catch {
      setStatus({ type: 'error', message: 'Không thể cập nhật hồ sơ. Kiểm tra kết nối rồi thử lại.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="workspace-page workspace-page--narrow">
      <span className="workspace-kicker">Tài khoản</span><h1>Thông tin cá nhân</h1>
      <p className="workspace-lead">Chỉ họ tên và số điện thoại được phép cập nhật ở frontend. Vai trò và trạng thái tài khoản do máy chủ quản lý.</p>
      <form className="workspace-form" onSubmit={handleSubmit}>
        <AuthField id="profile-full-name" name="fullName" label="Họ và tên" value={values.fullName} onChange={(event) => setValues((current) => ({ ...current, fullName: event.target.value }))} autoComplete="name" required />
        <AuthField id="profile-email" name="email" label="Email" value={auth.user?.email || ''} onChange={() => {}} autoComplete="email" disabled />
        <AuthField id="profile-phone" name="phone" type="tel" label="Số điện thoại" value={values.phone} onChange={(event) => setValues((current) => ({ ...current, phone: event.target.value }))} autoComplete="tel" />
        {status && <p className={`workspace-form__status is-${status.type}`} role="status">{status.message}</p>}
        <button className="button button--primary" type="submit" disabled={saving}>{saving ? <><LoaderCircle size={16} className="spin" /> Đang lưu...</> : 'Lưu thay đổi'}</button>
      </form>
    </section>
  )
}

function StaffInvitationForm({ branches = [], onCreated }) {
  const auth = useAuth()
  const isOwner = auth.role === 'OWNER'
  const activeBranches = branches.filter((branch) => branch.is_active)
  const [values, setValues] = useState({
    fullName: '',
    email: '',
    username: '',
    phone: '',
    password: '',
    roleCode: 'SALES_STAFF',
    branchId: auth.branchId || '',
  })
  const [sendInviteOnly, setSendInviteOnly] = useState(false)
  const [errors, setErrors] = useState({})
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState(null)

  useEffect(() => {
    setValues((current) => ({
      ...current,
      roleCode: isOwner ? current.roleCode : 'SALES_STAFF',
      branchId: isOwner ? (current.branchId || activeBranches[0]?.id || '') : (auth.branchId || ''),
    }))
  }, [auth.branchId, isOwner, branches])

  const updateField = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setStatus(null)
  }

  const submit = async (event) => {
    event.preventDefault()
    const payload = {
      ...values,
      roleCode: isOwner ? values.roleCode : 'SALES_STAFF',
      branchId: isOwner ? values.branchId : (auth.branchId || ''),
      sendInvite: sendInviteOnly,
      requireBranch: true,
    }
    const nextErrors = validateStaffForm(payload)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    setPending(true)
    setStatus(null)
    try {
      await auth.inviteStaff({
        ...payload,
        password: sendInviteOnly ? '' : values.password,
      })
      setStatus({
        type: 'success',
        message: sendInviteOnly
          ? `Đã gửi lời mời (${ROLE_LABEL[payload.roleCode]}) tới ${values.email.trim()}.`
          : `Đã tạo tài khoản ${ROLE_LABEL[payload.roleCode]} cho ${values.fullName.trim()} (${values.email.trim()}).`,
      })
      setValues({
        fullName: '',
        email: '',
        username: '',
        phone: '',
        password: '',
        roleCode: 'SALES_STAFF',
        branchId: isOwner ? (activeBranches[0]?.id || '') : (auth.branchId || ''),
      })
      await onCreated?.()
    } catch (error) {
      setStatus({
        type: 'error',
        message: error?.message || 'Không thể tạo tài khoản nhân viên. Kiểm tra quyền, chi nhánh và dữ liệu rồi thử lại.',
      })
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="workspace-form" onSubmit={submit} noValidate>
      <div className="commerce-form-grid">
        <AuthField id="staff-invite-name" name="fullName" label="Họ và tên" placeholder="Họ và tên nhân viên" icon={UserRound} value={values.fullName} onChange={(event) => updateField('fullName', event.target.value)} error={errors.fullName} autoComplete="name" required />
        <AuthField id="staff-invite-email" name="email" type="email" label="Email" placeholder="nhanvien@example.com" icon={Mail} value={values.email} onChange={(event) => updateField('email', event.target.value)} error={errors.email} autoComplete="email" required />
        <AuthField id="staff-invite-username" name="username" label="Tên đăng nhập (tùy chọn)" placeholder="Tên đăng nhập (tùy chọn)" icon={UserRound} value={values.username} onChange={(event) => updateField('username', event.target.value)} error={errors.username} autoComplete="off" />
        <AuthField id="staff-invite-phone" name="phone" type="tel" label="Số điện thoại (tùy chọn)" placeholder="Số điện thoại (tùy chọn)" icon={Phone} value={values.phone} onChange={(event) => updateField('phone', event.target.value)} error={errors.phone} autoComplete="tel" />
        <label className="field">
          <span className="field__label">Vai trò được cấp</span>
          <select
            value={isOwner ? values.roleCode : 'SALES_STAFF'}
            disabled={!isOwner}
            onChange={(event) => updateField('roleCode', event.target.value)}
          >
            <option value="SALES_STAFF">Nhân viên bán hàng (SALES_STAFF)</option>
            {isOwner && <option value="BRANCH_MANAGER">Quản lý chi nhánh (BRANCH_MANAGER)</option>}
          </select>
          {errors.roleCode && <span className="field__error">{errors.roleCode}</span>}
        </label>
        <label className="field">
          <span className="field__label">Chi nhánh làm việc</span>
          <select
            value={isOwner ? values.branchId : (auth.branchId || '')}
            disabled={!isOwner}
            onChange={(event) => updateField('branchId', event.target.value)}
          >
            {!activeBranches.length && <option value="">Chưa có chi nhánh hoạt động</option>}
            {activeBranches.map((branch) => (
              <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>
            ))}
          </select>
          {errors.branchId && <span className="field__error">{errors.branchId}</span>}
        </label>
        {!sendInviteOnly && (
          <AuthField id="staff-invite-password" name="password" type="password" label="Mật khẩu nhân viên" placeholder="Mật khẩu tối thiểu 8 ký tự" icon={Lock} value={values.password} onChange={(event) => updateField('password', event.target.value)} error={errors.password} autoComplete="new-password" required />
        )}
      </div>
      <label className="commerce-checkbox">
        <input type="checkbox" checked={sendInviteOnly} onChange={(event) => { setSendInviteOnly(event.target.checked); setErrors((current) => ({ ...current, password: undefined })); setStatus(null) }} />
        <span>Gửi email mời kích hoạt thay vì đặt mật khẩu trực tiếp</span>
      </label>
      {status && <p className={`workspace-form__status is-${status.type}`} role="status">{status.message}</p>}
      <div className="commerce-form-actions">
        <button className="button button--primary" type="submit" disabled={pending || auth.status !== 'authenticated'}>
          {pending ? <><LoaderCircle size={16} className="spin" /> Đang xử lý...</> : sendInviteOnly ? 'Gửi lời mời' : 'Tạo tài khoản nhân viên'}
        </button>
      </div>
      <p className="workspace-form__hint">
        {isOwner
          ? 'OWNER có thể tạo Quản lý chi nhánh hoặc Nhân viên bán hàng cho bất kỳ chi nhánh nào đang hoạt động.'
          : 'Quản lý chi nhánh chỉ được tạo Nhân viên bán hàng (SALES_STAFF) thuộc chi nhánh của mình; máy chủ từ chối mọi yêu cầu nâng quyền hoặc gán sang chi nhánh khác.'}
      </p>
    </form>
  )
}

export default function WorkspacePage() {
  const location = useLocation()
  const path = location.pathname.replace(/\/$/, '') || '/'

  if (path === '/management') return <ManagementDashboard />
  if (path === '/account') return <AccountDashboard />
  if (path === '/account/profile') return <ProfileEditor />
  if (path === '/account/checkout') return <CheckoutPage />
  if (path === '/account/orders' || path.startsWith('/account/orders/')) return <OrdersPage customerView />
  if (path === '/account/favorites') return <FavoritesPage />
  if (path === '/account/addresses') return <AddressBookPage />
  if (path === '/management/branches') return <BranchManagementPage />
  if (path === '/management/pos') return <PosCounterPage />
  if (path === '/management/approvals') return <ApprovalQueuePage />
  if (path === '/management/products' || path.startsWith('/management/products/')) return <ProductsManager />
  if (path === '/management/categories') return <CategoriesManager />
  if (path === '/management/inventory') return <InventoryManager />
  if (path === '/management/orders' || path.startsWith('/management/orders/')) return <OrdersPage />
  if (path === '/management/staff') return <StaffManagementPage />
  if (path === '/management/reports') return <RevenueReportPage />
  if (path === '/management/settings') return <StoreSettingsPage />
  if (path === '/management/audit-logs') return <AuditLogPage />
  if (path === '/management/banners') return <BannerManagerPage />
  if (path === '/management/promotions') return <PromotionManagerPage />

  const title = path.startsWith('/management') ? 'Chức năng quản lý' : 'Tài khoản T-clothes'
  const description = 'Module đang được chuẩn bị.'
  return (
    <section className="workspace-page">
      <span className="workspace-kicker">{path.startsWith('/management') ? 'Quản lý cửa hàng' : 'Tài khoản T-clothes'}</span>
      <h1>{title}</h1><p className="workspace-lead">{description}</p>
      <div className="workspace-panel workspace-panel--placeholder"><ShieldCheck size={22} aria-hidden="true" /><p>Chức năng này đã được phân quyền; module nghiệp vụ chưa được triển khai.</p></div>
    </section>
  )
}

function FavoritesPage() {
  const auth = useAuth()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [removingId, setRemovingId] = useState('')
  const refresh = async () => {
    setLoading(true)
    try { setProducts(await loadFavoriteProducts(auth.user.id)); setFailed(false) }
    catch { setFailed(true) }
    finally { setLoading(false) }
  }
  useEffect(() => { if (auth.user?.id) void refresh(); else setLoading(false) }, [auth.user?.id])
  const remove = async (product) => {
    setRemovingId(product.id)
    try { await setFavorite(auth.user.id, product.id, false); setProducts((current) => current.filter((item) => item.id !== product.id)) }
    catch { setFailed(true) }
    finally { setRemovingId('') }
  }
  return <section className="workspace-page"><span className="workspace-kicker">Tài khoản</span><h1>Sản phẩm yêu thích</h1><p className="workspace-lead">Danh sách lưu theo tài khoản của bạn.</p>{loading ? <LoaderCircle className="spin" aria-label="Đang tải" /> : failed ? <div className="workspace-panel workspace-panel--placeholder"><p>Không tải được sản phẩm yêu thích. Kiểm tra kết nối và quyền truy cập.</p><button className="button button--outline" onClick={() => void refresh()}>Thử lại</button></div> : products.length ? <div className="commerce-record-list">{products.map((product) => <article className="commerce-record favorite-record" key={product.id}>{product.image && <img src={product.image} alt={product.imageAlt} />}<div className="commerce-record__main"><strong>{product.name}</strong><span>{product.categoryLabel}</span><span>{formatPrice(product.price)}</span></div><button className="commerce-icon-button" type="button" aria-label={`Xóa ${product.name} khỏi yêu thích`} disabled={removingId === product.id} onClick={() => void remove(product)}><Trash2 size={16} /></button></article>)}</div> : <div className="workspace-panel commerce-empty"><Heart size={24} /><p>Bạn chưa lưu sản phẩm yêu thích.</p><Link className="button button--outline" to="/">Khám phá sản phẩm</Link></div>}</section>
}

function StaffManagementPage() {
  const auth = useAuth()
  const isOwner = auth.role === 'OWNER'
  const [staff, setStaff] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [assigningId, setAssigningId] = useState('')
  const [draft, setDraft] = useState({ fullName: '', phone: '' })
  const [assignDraft, setAssignDraft] = useState({ roleCode: 'SALES_STAFF', branchId: '' })
  const [busyId, setBusyId] = useState('')
  const [status, setStatus] = useState(null)

  const refresh = async () => {
    if (!auth.storeId) { setLoading(false); setFailed(true); return }
    setLoading(true)
    try {
      const [staffRows, branchRows] = await Promise.all([
        listManagedStaff(auth.storeId),
        listStoreBranches(auth.storeId),
      ])
      setStaff(staffRows)
      setBranches(branchRows)
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void refresh() }, [auth.storeId])

  const activeBranches = branches.filter((branch) => branch.is_active)

  const edit = (member) => {
    setAssigningId('')
    setEditingId(member.staff_id)
    setDraft({ fullName: member.full_name, phone: member.phone || '' })
    setStatus(null)
  }

  const startAssign = (member) => {
    setEditingId('')
    setAssigningId(member.staff_id)
    setAssignDraft({
      roleCode: member.role_code === 'BRANCH_MANAGER' ? 'BRANCH_MANAGER' : 'SALES_STAFF',
      branchId: member.branch_id || activeBranches[0]?.id || '',
    })
    setStatus(null)
  }

  const save = async (event) => {
    event.preventDefault()
    setBusyId(editingId)
    setStatus(null)
    try {
      await updateManagedStaff(editingId, draft.fullName, draft.phone)
      setEditingId('')
      setStatus({ type: 'success', message: 'Đã cập nhật hồ sơ nhân viên.' })
      await refresh()
    } catch {
      setStatus({ type: 'error', message: 'Không thể cập nhật hồ sơ nhân viên.' })
    } finally {
      setBusyId('')
    }
  }

  const saveAssignment = async (event) => {
    event.preventDefault()
    if (!assignDraft.branchId) {
      setStatus({ type: 'error', message: 'Chọn chi nhánh đang hoạt động để phân công.' })
      return
    }
    setBusyId(assigningId)
    setStatus(null)
    try {
      await assignStaffBranchRole(assigningId, assignDraft.roleCode, assignDraft.branchId)
      setAssigningId('')
      setStatus({ type: 'success', message: 'Đã phân công vai trò và chi nhánh mới cho nhân sự.' })
      await refresh()
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Không thể phân công vai trò/chi nhánh.' })
    } finally {
      setBusyId('')
    }
  }

  const toggleActive = async (member) => {
    setBusyId(member.staff_id)
    setStatus(null)
    try {
      await setManagedStaffActive(member.staff_id, !member.is_active)
      setStatus({
        type: 'success',
        message: member.is_active ? 'Đã khóa quyền truy cập nhân sự.' : 'Đã kích hoạt lại quyền truy cập nhân sự.',
      })
      await refresh()
    } catch {
      setStatus({ type: 'error', message: 'Không thể đổi trạng thái nhân viên.' })
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="workspace-page">
      <span className="workspace-kicker">{isOwner ? 'Quản lý toàn hệ thống' : `Quản lý chi nhánh ${auth.branchName || ''}`}</span>
      <h1>Quản lý nhân sự theo chi nhánh</h1>
      <p className="workspace-lead">
        {isOwner
          ? 'OWNER quản lý tài khoản Quản lý chi nhánh (BRANCH_MANAGER) và Nhân viên bán hàng (SALES_STAFF), phân công hoặc điều chuyển chi nhánh và khóa/mở quyền.'
          : 'Quản lý chi nhánh chỉ xem, tạo và quản lý tài khoản SALES_STAFF thuộc chi nhánh mình phụ trách.'}
      </p>

      <div className="workspace-panel commerce-editor">
        <h2>{isOwner ? 'Tạo tài khoản Quản lý / Nhân viên bán hàng' : `Tạo Nhân viên bán hàng (${auth.branchName || ''})`}</h2>
        <StaffInvitationForm branches={branches} onCreated={refresh} />
      </div>

      <StatusMessage value={status} />

      {loading ? <p className="commerce-loading"><LoaderCircle className="spin" size={17} /> Đang tải danh sách nhân sự...</p> : failed ? (
        <div className="workspace-panel workspace-panel--placeholder">
          <p>Không tải được danh sách nhân sự; kiểm tra migration và quyền quản trị.</p>
          <button className="button button--outline" onClick={() => void refresh()}>Thử lại</button>
        </div>
      ) : (
        <div className="commerce-record-list">
          {staff.map((member) => (
            <article className="commerce-record staff-record" key={member.staff_id}>
              <div className="commerce-record__main">
                <strong>
                  {member.full_name || 'Chưa có tên'}{' '}
                  <span className="commerce-pill">{ROLE_LABEL[member.role_code] || member.role_code}</span>
                  {member.needs_branch_assignment ? (
                    <span className="commerce-pill commerce-pill--warn">Chưa phân công chi nhánh</span>
                  ) : (
                    <span className="commerce-pill">{member.branch_name}{member.branch_code ? ` (${member.branch_code})` : ''}</span>
                  )}
                </strong>
                <span>{member.username ? `@${member.username} · ` : ''}{member.email}</span>
                <span>{member.phone || 'Chưa có số điện thoại'} · {member.account_status === 'ACTIVE' ? 'Hồ sơ hoạt động' : 'Hồ sơ bị vô hiệu hóa'}</span>
                <small>{member.is_active ? 'Đang kích hoạt quyền làm việc' : 'Đã khóa quyền truy cập'}</small>
              </div>
              <div className="commerce-form-actions">
                <button type="button" className="button button--outline" onClick={() => edit(member)}>Sửa hồ sơ</button>
                {isOwner && (
                  <button type="button" className="button button--outline" onClick={() => startAssign(member)}>
                    Phân công chi nhánh
                  </button>
                )}
                <button
                  type="button"
                  className="button button--outline"
                  disabled={busyId === member.staff_id || (member.account_status !== 'ACTIVE' && !member.is_active)}
                  onClick={() => void toggleActive(member)}
                >
                  {member.is_active ? 'Khóa tài khoản' : 'Kích hoạt'}
                </button>
              </div>

              {editingId === member.staff_id && (
                <form className="staff-edit-form" onSubmit={save}>
                  <AuthField id={`staff-name-${member.staff_id}`} label="Họ tên" value={draft.fullName} onChange={(event) => setDraft((current) => ({ ...current, fullName: event.target.value }))} required minLength={2} maxLength={120} />
                  <AuthField id={`staff-phone-${member.staff_id}`} label="Số điện thoại" type="tel" value={draft.phone} onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))} maxLength={30} />
                  <div className="commerce-form-actions">
                    <button className="button button--primary" disabled={busyId === member.staff_id}>Lưu</button>
                    <button type="button" className="button button--outline" onClick={() => setEditingId('')}>Hủy</button>
                  </div>
                </form>
              )}

              {isOwner && assigningId === member.staff_id && (
                <form className="staff-edit-form" onSubmit={saveAssignment}>
                  <label className="field">
                    <span className="field__label">Vai trò mới</span>
                    <select value={assignDraft.roleCode} onChange={(event) => setAssignDraft((old) => ({ ...old, roleCode: event.target.value }))}>
                      <option value="SALES_STAFF">Nhân viên bán hàng (SALES_STAFF)</option>
                      <option value="BRANCH_MANAGER">Quản lý chi nhánh (BRANCH_MANAGER)</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="field__label">Chi nhánh phân công</span>
                    <select value={assignDraft.branchId} onChange={(event) => setAssignDraft((old) => ({ ...old, branchId: event.target.value }))} required>
                      <option value="">Chọn chi nhánh...</option>
                      {activeBranches.map((branch) => (
                        <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>
                      ))}
                    </select>
                  </label>
                  <div className="commerce-form-actions">
                    <button className="button button--primary" disabled={busyId === member.staff_id}>Lưu phân công</button>
                    <button type="button" className="button button--outline" onClick={() => setAssigningId('')}>Hủy</button>
                  </div>
                </form>
              )}
            </article>
          ))}
          {!staff.length && <p className="workspace-notice">Chưa có nhân sự trong phạm vi quản lý của bạn.</p>}
        </div>
      )}
    </section>
  )
}

function StatusMessage({ value }) {
  return value && <p className={`workspace-form__status is-${value.type}`} role={value.type === 'error' ? 'alert' : 'status'}>{value.message}</p>
}

function StoreSettingsPage() {
  const auth = useAuth()
  const [values, setValues] = useState({ contactEmail: '', contactPhone: '', addressLine: '', announcement: '' })
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState(null)
  const refresh = async () => {
    if (!auth.storeId) { setFailed(true); setLoading(false); return }
    setLoading(true)
    try { const row = await loadStoreSettings(auth.storeId); setValues({ contactEmail: row.contact_email, contactPhone: row.contact_phone, addressLine: row.address_line, announcement: row.announcement }); setFailed(false) }
    catch { setFailed(true) }
    finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [auth.storeId])
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setStatus(null)
    try { await saveStoreSettings(auth.storeId, values); setStatus({ type: 'success', message: 'Đã lưu thông tin liên hệ cửa hàng.' }) }
    catch { setStatus({ type: 'error', message: 'Không thể lưu. Máy chủ xác minh quyền Owner và dữ liệu.' }) }
    finally { setSaving(false) }
  }
  return <section className="workspace-page"><span className="workspace-kicker">Chủ cửa hàng</span><h1>Cài đặt cửa hàng</h1><p className="workspace-lead">Thông tin hỗ trợ được đọc công khai ở mức storefront; chỉ Owner có thể cập nhật. Chưa lưu khóa bí mật hoặc cấu hình thanh toán tại đây.</p>{loading ? <p className="commerce-loading"><LoaderCircle className="spin" size={17} /> Đang tải...</p> : failed ? <div className="workspace-panel workspace-panel--placeholder"><p>Chưa tải được cài đặt. Kiểm tra migration `store_settings`.</p><button className="button button--outline" onClick={() => void refresh()}>Thử lại</button></div> : <form className="workspace-panel commerce-editor" onSubmit={submit}><div className="commerce-form-grid"><AuthField id="store-email" label="Email hỗ trợ" type="email" maxLength={254} value={values.contactEmail} onChange={(event) => setValues((current) => ({ ...current, contactEmail: event.target.value }))} /><AuthField id="store-phone" label="Điện thoại hỗ trợ" type="tel" maxLength={30} value={values.contactPhone} onChange={(event) => setValues((current) => ({ ...current, contactPhone: event.target.value }))} /><AuthField id="store-address" label="Địa chỉ cửa hàng" maxLength={300} value={values.addressLine} onChange={(event) => setValues((current) => ({ ...current, addressLine: event.target.value }))} /><label className="field commerce-form-wide"><span className="field__label">Thông báo công khai</span><textarea rows={3} maxLength={500} value={values.announcement} onChange={(event) => setValues((current) => ({ ...current, announcement: event.target.value }))} /></label></div><StatusMessage value={status} /><button className="button button--primary" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu cài đặt'}</button></form>}</section>
}

function AuditLogPage() {
  const auth = useAuth()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const refresh = async () => {
    if (!auth.storeId) { setFailed(true); setLoading(false); return }
    setLoading(true)
    try { setRows(await listAuditLogs(auth.storeId)); setFailed(false) }
    catch { setFailed(true) }
    finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [auth.storeId])
  return <section className="workspace-page"><span className="workspace-kicker">Chủ cửa hàng</span><h1>Nhật ký hoạt động</h1><p className="workspace-lead">100 thay đổi gần nhất trong cửa hàng. Bản ghi chỉ đọc và được ghi ở database/Edge Function.</p>{loading ? <p className="commerce-loading"><LoaderCircle className="spin" size={17} /> Đang tải...</p> : failed ? <div className="workspace-panel workspace-panel--placeholder"><p>Không tải được nhật ký. Máy chủ chỉ cho Owner có `audit.view` đọc dữ liệu.</p><button className="button button--outline" onClick={() => void refresh()}>Thử lại</button></div> : <div className="commerce-record-list">{rows.map((row) => <article className="audit-record" key={row.id}><header><strong>{row.action}</strong><time>{new Date(row.created_at).toLocaleString('vi-VN')}</time></header><p>{row.resource_type} · {row.resource_id || '—'} · Actor {row.actor_id?.slice(0, 8) || 'Hệ thống'}</p>{(row.old_value || row.new_value) && <details><summary>Chi tiết thay đổi</summary><pre>{JSON.stringify({ old: row.old_value, new: row.new_value }, null, 2)}</pre></details>}</article>)}{!rows.length && <p className="workspace-notice">Chưa có nhật ký.</p>}</div>}</section>
}

function dateForInput(value) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

const emptyBanner = { title: '', imageUrl: '', imageAlt: '', targetUrl: '/', sortOrder: '0', startsAt: '', endsAt: '', isActive: true }

function BannerManagerPage() {
  const auth = useAuth()
  const [items, setItems] = useState([])
  const [values, setValues] = useState(emptyBanner)
  const [editingId, setEditingId] = useState('')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState(null)
  const refresh = async () => {
    if (!auth.storeId) { setFailed(true); setLoading(false); return }
    setLoading(true)
    try { setItems(await listBanners(auth.storeId)); setFailed(false) }
    catch { setFailed(true) }
    finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [auth.storeId])
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setStatus(null)
    try { await saveBanner(auth.storeId, values, editingId || null); setStatus({ type: 'success', message: 'Đã lưu banner.' }); setValues(emptyBanner); setEditingId(''); await refresh() }
    catch { setStatus({ type: 'error', message: 'Không thể lưu banner. Kiểm tra URL ảnh và thời gian hiển thị.' }) }
    finally { setSaving(false) }
  }
  const edit = (item) => { setEditingId(item.id); setValues({ title: item.title, imageUrl: item.image_url, imageAlt: item.image_alt || '', targetUrl: item.target_url || '/', sortOrder: String(item.sort_order), startsAt: dateForInput(item.starts_at), endsAt: dateForInput(item.ends_at), isActive: item.is_active }); setStatus(null) }
  const remove = async (item) => {
    if (!window.confirm(`Xóa banner “${item.title}”?`)) return
    try { await deleteBanner(auth.storeId, item.id); await refresh(); setStatus({ type: 'success', message: 'Đã xóa banner.' }) }
    catch { setStatus({ type: 'error', message: 'Không thể xóa banner.' }) }
  }
  return <section className="workspace-page"><span className="workspace-kicker">Chủ cửa hàng</span><h1>Banner trang chủ</h1><p className="workspace-lead">Banner hoạt động được hiển thị trong hero storefront theo thứ tự. Ảnh cần là URL công khai; upload từ máy chưa có.</p><form className="workspace-panel commerce-editor" onSubmit={submit}><h2>{editingId ? 'Sửa banner' : 'Tạo banner'}</h2><div className="commerce-form-grid"><AuthField id="banner-title" label="Tiêu đề" value={values.title} onChange={(event) => setValues((current) => ({ ...current, title: event.target.value }))} required minLength={2} maxLength={120} /><AuthField id="banner-image" label="URL ảnh công khai" type="url" value={values.imageUrl} onChange={(event) => setValues((current) => ({ ...current, imageUrl: event.target.value }))} required maxLength={2000} /><AuthField id="banner-alt" label="Mô tả ảnh" value={values.imageAlt} onChange={(event) => setValues((current) => ({ ...current, imageAlt: event.target.value }))} maxLength={200} /><AuthField id="banner-target" label="Đường dẫn đích" value={values.targetUrl} onChange={(event) => setValues((current) => ({ ...current, targetUrl: event.target.value }))} maxLength={1000} /><AuthField id="banner-order" label="Thứ tự" type="number" min="0" max="10000" value={values.sortOrder} onChange={(event) => setValues((current) => ({ ...current, sortOrder: event.target.value }))} /><AuthField id="banner-start" label="Bắt đầu (tùy chọn)" type="datetime-local" value={values.startsAt} onChange={(event) => setValues((current) => ({ ...current, startsAt: event.target.value }))} /><AuthField id="banner-end" label="Kết thúc (tùy chọn)" type="datetime-local" value={values.endsAt} onChange={(event) => setValues((current) => ({ ...current, endsAt: event.target.value }))} /><label className="commerce-checkbox"><input type="checkbox" checked={values.isActive} onChange={(event) => setValues((current) => ({ ...current, isActive: event.target.checked }))} /> Đang hoạt động</label></div><StatusMessage value={status} /><div className="commerce-form-actions"><button className="button button--primary" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu banner'}</button>{editingId && <button type="button" className="button button--outline" onClick={() => { setEditingId(''); setValues(emptyBanner) }}>Hủy</button>}</div></form>{loading ? <p className="commerce-loading"><LoaderCircle className="spin" size={17} /> Đang tải...</p> : failed ? <div className="workspace-panel workspace-panel--placeholder"><p>Không tải banner; kiểm tra migration và quyền.</p><button className="button button--outline" onClick={() => void refresh()}>Thử lại</button></div> : <div className="commerce-record-list">{items.map((item) => <article className="commerce-record" key={item.id}><img className="banner-preview" src={item.image_url} alt={item.image_alt || ''} /><div className="commerce-record__main"><strong>{item.title}</strong><span>{item.is_active ? 'Đang hoạt động' : 'Đã tắt'} · thứ tự {item.sort_order}</span><small>{item.target_url}</small></div><div className="commerce-form-actions"><button type="button" className="button button--outline" onClick={() => edit(item)}>Sửa</button><button type="button" className="commerce-icon-button" aria-label={`Xóa ${item.title}`} onClick={() => void remove(item)}><Trash2 size={16} /></button></div></article>)}{!items.length && <p className="workspace-notice">Chưa có banner.</p>}</div>}</section>
}

const emptyPromotion = { name: '', code: '', discountType: 'PERCENT', discountValue: '10', minimumSubtotal: '0', maxRedemptions: '', startsAt: '', endsAt: '', isActive: true }

function PromotionManagerPage() {
  const auth = useAuth()
  const [items, setItems] = useState([])
  const [values, setValues] = useState(emptyPromotion)
  const [editingId, setEditingId] = useState('')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState(null)
  const refresh = async () => {
    if (!auth.storeId) { setFailed(true); setLoading(false); return }
    setLoading(true)
    try { setItems(await listPromotions(auth.storeId)); setFailed(false) }
    catch { setFailed(true) }
    finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [auth.storeId])
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setStatus(null)
    try { await savePromotion(auth.storeId, values, editingId || null); setStatus({ type: 'success', message: 'Đã lưu khuyến mãi.' }); setValues(emptyPromotion); setEditingId(''); await refresh() }
    catch { setStatus({ type: 'error', message: 'Không thể lưu. Kiểm tra mã duy nhất và ngày bắt đầu/kết thúc.' }) }
    finally { setSaving(false) }
  }
  const edit = (item) => { setEditingId(item.id); setValues({ name: item.name, code: item.code, discountType: item.discount_type, discountValue: String(item.discount_value), minimumSubtotal: String(item.minimum_subtotal), maxRedemptions: item.max_redemptions == null ? '' : String(item.max_redemptions), startsAt: dateForInput(item.starts_at), endsAt: dateForInput(item.ends_at), isActive: item.is_active }); setStatus(null) }
  const remove = async (item) => {
    if (!window.confirm(`Xóa khuyến mãi “${item.code}”?`)) return
    try { await deletePromotion(auth.storeId, item.id); await refresh(); setStatus({ type: 'success', message: 'Đã xóa khuyến mãi.' }) }
    catch { setStatus({ type: 'error', message: 'Không thể xóa chương trình đã được sử dụng; hãy tắt chương trình.' }) }
  }
  return <section className="workspace-page"><span className="workspace-kicker">Chủ cửa hàng</span><h1>Khuyến mãi</h1><p className="workspace-lead">Mã được kiểm tra trong checkout phía database; giới hạn lượt và mỗi khách dùng một lần được áp dụng khi chốt đơn.</p><form className="workspace-panel commerce-editor" onSubmit={submit}><h2>{editingId ? 'Sửa khuyến mãi' : 'Tạo khuyến mãi'}</h2><div className="commerce-form-grid"><AuthField id="promo-name" label="Tên chương trình" value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} required minLength={2} maxLength={120} /><AuthField id="promo-code" label="Mã khuyến mãi" value={values.code} onChange={(event) => setValues((current) => ({ ...current, code: event.target.value.toUpperCase() }))} required pattern="[A-Z0-9][A-Z0-9_-]{2,39}" maxLength={40} /><label className="field"><span className="field__label">Kiểu giảm</span><select value={values.discountType} onChange={(event) => setValues((current) => ({ ...current, discountType: event.target.value }))}><option value="PERCENT">Phần trăm</option><option value="FIXED">Số tiền (₫)</option></select></label><AuthField id="promo-value" label={values.discountType === 'PERCENT' ? 'Phần trăm giảm' : 'Số tiền giảm (₫)'} type="number" min="0.01" max={values.discountType === 'PERCENT' ? '100' : undefined} step="0.01" value={values.discountValue} onChange={(event) => setValues((current) => ({ ...current, discountValue: event.target.value }))} required /><AuthField id="promo-minimum" label="Đơn tối thiểu (₫)" type="number" min="0" step="1000" value={values.minimumSubtotal} onChange={(event) => setValues((current) => ({ ...current, minimumSubtotal: event.target.value }))} /><AuthField id="promo-uses" label="Tổng lượt dùng (trống = không giới hạn)" type="number" min="1" step="1" value={values.maxRedemptions} onChange={(event) => setValues((current) => ({ ...current, maxRedemptions: event.target.value }))} /><AuthField id="promo-start" label="Bắt đầu" type="datetime-local" value={values.startsAt} onChange={(event) => setValues((current) => ({ ...current, startsAt: event.target.value }))} required /><AuthField id="promo-end" label="Kết thúc" type="datetime-local" value={values.endsAt} onChange={(event) => setValues((current) => ({ ...current, endsAt: event.target.value }))} required /><label className="commerce-checkbox"><input type="checkbox" checked={values.isActive} onChange={(event) => setValues((current) => ({ ...current, isActive: event.target.checked }))} /> Đang hoạt động</label></div><StatusMessage value={status} /><div className="commerce-form-actions"><button className="button button--primary" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu khuyến mãi'}</button>{editingId && <button type="button" className="button button--outline" onClick={() => { setEditingId(''); setValues(emptyPromotion) }}>Hủy</button>}</div></form>{loading ? <p className="commerce-loading"><LoaderCircle className="spin" size={17} /> Đang tải...</p> : failed ? <div className="workspace-panel workspace-panel--placeholder"><p>Không tải chương trình; kiểm tra migration và quyền.</p><button className="button button--outline" onClick={() => void refresh()}>Thử lại</button></div> : <div className="commerce-record-list">{items.map((item) => <article className="commerce-record" key={item.id}><div className="commerce-record__main"><strong>{item.name} · {item.code}</strong><span>{item.discount_type === 'PERCENT' ? `${item.discount_value}%` : formatPrice(Number(item.discount_value))} · đơn từ {formatPrice(Number(item.minimum_subtotal))}</span><small>{new Date(item.starts_at).toLocaleString('vi-VN')} — {new Date(item.ends_at).toLocaleString('vi-VN')} · {item.is_active ? 'Đang bật' : 'Đã tắt'}</small></div><div className="commerce-form-actions"><button type="button" className="button button--outline" onClick={() => edit(item)}>Sửa</button><button type="button" className="commerce-icon-button" aria-label={`Xóa ${item.code}`} onClick={() => void remove(item)}><Trash2 size={16} /></button></div></article>)}{!items.length && <p className="workspace-notice">Chưa có khuyến mãi.</p>}</div>}</section>
}
