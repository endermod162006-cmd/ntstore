import { useCallback, useEffect, useMemo, useState } from 'react'
import { Building2, CheckCircle2, ClipboardCheck, CreditCard, LoaderCircle, PackagePlus, Plus, RefreshCw, Store, Trash2, XCircle } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { PERMISSION, ROLE_LABEL } from '../auth/permissions'
import { AuthField } from '../components/AuthField'
import { formatPrice } from '../data/products'
import { listInventory, listManagedProducts } from '../services/commerceService'
import {
  approvePosTransaction,
  approveStockRequest,
  cancelPosTransaction,
  cancelStockRequest,
  createPosTransactionDraft,
  createStockRequestDraft,
  createStoreBranch,
  deleteOrDeactivateBranch,
  listPosTransactions,
  listStockRequests,
  listStoreBranches,
  loadRevenueReport,
  rejectPosTransaction,
  rejectStockRequest,
  setStoreBranchActive,
  submitPosTransaction,
  submitStockRequest,
  updateStoreBranch,
} from '../services/managementService'

function StatusNotice({ value }) {
  if (!value) return null
  return (
    <p className={`workspace-form__status is-${value.type}`} role={value.type === 'error' ? 'alert' : 'status'}>
      {value.message}
    </p>
  )
}

function LoadingState({ label = 'Đang tải dữ liệu...' }) {
  return <p className="commerce-loading"><LoaderCircle size={17} className="spin" /> {label}</p>
}

function ErrorState({ message = 'Không thể tải dữ liệu từ máy chủ.', onRetry }) {
  return (
    <div className="workspace-panel workspace-panel--placeholder">
      <p>{message}</p>
      <button type="button" className="button button--outline" onClick={onRetry}>
        <RefreshCw size={15} /> Thử lại
      </button>
    </div>
  )
}

const REQUEST_STATUS_LABEL = Object.freeze({
  DRAFT: 'Nháp',
  PENDING_APPROVAL: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã hủy',
})

const PAYMENT_METHOD_LABEL = Object.freeze({
  CASH: 'Tiền mặt tại quầy',
  BANK_TRANSFER_MANUAL: 'Chuyển khoản đối soát thủ công',
  CARD_POS_TERMINAL: 'Máy quẹt thẻ tại quầy',
})

const emptyBranchForm = { code: '', name: '', address: '', phone: '', isDefaultOnline: false }

export function BranchManagementPage() {
  const auth = useAuth()
  const [branches, setBranches] = useState([])
  const [values, setValues] = useState(emptyBranchForm)
  const [editingId, setEditingId] = useState('')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [status, setStatus] = useState(null)

  const refresh = useCallback(async () => {
    if (!auth.storeId) { setLoading(false); setFailed(true); return }
    setLoading(true)
    try {
      setBranches(await listStoreBranches(auth.storeId))
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [auth.storeId])

  useEffect(() => { void refresh() }, [refresh])

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setStatus(null)
    try {
      if (editingId) {
        await updateStoreBranch(editingId, values)
        setStatus({ type: 'success', message: 'Đã cập nhật thông tin chi nhánh.' })
      } else {
        await createStoreBranch(auth.storeId, values)
        setStatus({ type: 'success', message: 'Đã tạo chi nhánh mới và khởi tạo bảng tồn kho 0 cho các SKU.' })
      }
      setEditingId('')
      setValues(emptyBranchForm)
      await refresh()
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Không thể lưu chi nhánh. Kiểm tra mã duy nhất và quyền OWNER.' })
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (branch) => {
    setEditingId(branch.id)
    setValues({
      code: branch.code || '',
      name: branch.name || '',
      address: branch.address || '',
      phone: branch.phone || '',
      isDefaultOnline: Boolean(branch.is_default_online),
    })
    setStatus(null)
  }

  const toggleActive = async (branch) => {
    setBusyId(branch.id)
    setStatus(null)
    try {
      await setStoreBranchActive(branch.id, !branch.is_active)
      setStatus({ type: 'success', message: branch.is_active ? `Đã ngừng hoạt động chi nhánh ${branch.name}.` : `Đã kích hoạt lại chi nhánh ${branch.name}.` })
      await refresh()
    } catch {
      setStatus({ type: 'error', message: 'Không thể cập nhật trạng thái chi nhánh.' })
    } finally {
      setBusyId('')
    }
  }

  const handleDeleteOrDeactivate = async (branch) => {
    if (!window.confirm(`Xóa hoặc ngừng hoạt động chi nhánh "${branch.name}"? Chi nhánh đã có lịch sử sẽ được giữ lại dưới trạng thái ngừng hoạt động.`)) return
    setBusyId(branch.id)
    setStatus(null)
    try {
      const result = await deleteOrDeactivateBranch(branch.id)
      setStatus({ type: 'success', message: result?.message || 'Đã xử lý chi nhánh.' })
      if (editingId === branch.id) { setEditingId(''); setValues(emptyBranchForm) }
      await refresh()
    } catch {
      setStatus({ type: 'error', message: 'Không thể xóa hoặc ngừng hoạt động chi nhánh.' })
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="workspace-page">
      <span className="workspace-kicker">Chủ cửa hàng · Cơ cấu hệ thống</span>
      <h1>Quản lý chi nhánh</h1>
      <p className="workspace-lead">Chỉ OWNER được thêm, sửa hoặc ngừng hoạt động chi nhánh. Chi nhánh đã phát sinh nhân viên, tồn kho hoặc giao dịch sẽ chuyển sang ngừng hoạt động để bảo toàn lịch sử.</p>

      <form className="workspace-panel commerce-editor" onSubmit={submit}>
        <h2><Building2 size={18} /> {editingId ? 'Chỉnh sửa chi nhánh' : 'Thêm chi nhánh mới'}</h2>
        <div className="commerce-form-grid">
          <AuthField
            id="branch-code"
            label="Mã chi nhánh (IN HOA, VD: DN, CT)"
            value={values.code}
            onChange={(event) => setValues((old) => ({ ...old, code: event.target.value.toUpperCase() }))}
            required
            pattern="[A-Z0-9][A-Z0-9_-]{1,29}"
            maxLength={30}
          />
          <AuthField
            id="branch-name"
            label="Tên chi nhánh"
            value={values.name}
            onChange={(event) => setValues((old) => ({ ...old, name: event.target.value }))}
            required
            minLength={2}
            maxLength={120}
          />
          <AuthField
            id="branch-address"
            label="Địa chỉ"
            value={values.address}
            onChange={(event) => setValues((old) => ({ ...old, address: event.target.value }))}
            maxLength={300}
          />
          <AuthField
            id="branch-phone"
            label="Số điện thoại"
            type="tel"
            value={values.phone}
            onChange={(event) => setValues((old) => ({ ...old, phone: event.target.value }))}
            maxLength={30}
          />
          <label className="commerce-checkbox">
            <input
              type="checkbox"
              checked={values.isDefaultOnline}
              onChange={(event) => setValues((old) => ({ ...old, isDefaultOnline: event.target.checked }))}
            />
            <span>Ưu tiên mặc định cho đơn online khi không chọn chi nhánh</span>
          </label>
        </div>
        <StatusNotice value={status} />
        <div className="commerce-form-actions">
          <button className="button button--primary" type="submit" disabled={saving}>
            {saving ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}
            {editingId ? 'Lưu cập nhật' : 'Tạo chi nhánh'}
          </button>
          {editingId && (
            <button type="button" className="button button--outline" onClick={() => { setEditingId(''); setValues(emptyBranchForm) }}>
              Hủy
            </button>
          )}
        </div>
      </form>

      {loading ? <LoadingState label="Đang tải danh sách chi nhánh..." /> : failed ? <ErrorState onRetry={refresh} /> : (
        <div className="commerce-record-list">
          {branches.map((branch) => (
            <article className="commerce-record" key={branch.id}>
              <div className="commerce-record__main">
                <strong>
                  {branch.name} <span className="commerce-pill">{branch.code}</span>
                  {branch.is_default_online && <span className="commerce-pill">Ưu tiên Online</span>}
                  {!branch.is_active && <span className="commerce-pill commerce-pill--warn">Ngừng hoạt động</span>}
                </strong>
                <span>{branch.address || 'Chưa cập nhật địa chỉ'} · {branch.phone || 'Chưa có SĐT'}</span>
                <small>
                  Nhân sự: {branch.staff_count} · Tồn kho: {branch.total_stock_units} sp · Đơn online: {branch.orders_count} · Giao dịch quầy: {branch.pos_count} · Phiếu nhập: {branch.stock_requests_count}
                </small>
              </div>
              <div className="commerce-form-actions">
                <button type="button" className="button button--outline" onClick={() => startEdit(branch)}>Sửa</button>
                <button type="button" className="button button--outline" disabled={busyId === branch.id} onClick={() => void toggleActive(branch)}>
                  {branch.is_active ? 'Ngừng hoạt động' : 'Kích hoạt lại'}
                </button>
                <button type="button" className="commerce-icon-button" aria-label={`Xóa hoặc ngừng hoạt động ${branch.name}`} disabled={busyId === branch.id} onClick={() => void handleDeleteOrDeactivate(branch)}>
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          ))}
          {!branches.length && <p className="workspace-notice">Chưa có chi nhánh nào trong cửa hàng.</p>}
        </div>
      )}
    </section>
  )
}

function RequestHistoryTimeline({ history }) {
  if (!Array.isArray(history) || !history.length) return null
  return (
    <details className="approval-history">
      <summary>Lịch sử trạng thái ({history.length} bước)</summary>
      <ul>
        {history.map((step) => (
          <li key={step.id}>
            <strong>{REQUEST_STATUS_LABEL[step.new_status] || step.new_status}</strong>
            <span> · {step.actor_name} · {new Date(step.created_at).toLocaleString('vi-VN')}</span>
            {step.note && <small> — {step.note}</small>}
          </li>
        ))}
      </ul>
    </details>
  )
}

export function PosCounterPage() {
  const auth = useAuth()
  const isOwner = auth.role === 'OWNER'
  const [branches, setBranches] = useState([])
  const [catalogVariants, setCatalogVariants] = useState([])
  const [branchStocks, setBranchStocks] = useState([])
  const [transactions, setTransactions] = useState([])
  const [selectedBranchId, setSelectedBranchId] = useState(auth.branchId || '')
  const [lineItems, setLineItems] = useState([])
  const [pickerVariantId, setPickerVariantId] = useState('')
  const [pickerQty, setPickerQty] = useState('1')
  const [form, setForm] = useState({
    customerName: 'Khách lẻ tại quầy',
    customerPhone: '',
    paymentRecordingMethod: 'CASH',
    paymentReference: '',
    discountAmount: '0',
    note: '',
  })
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [status, setStatus] = useState(null)

  const activeBranchId = isOwner ? selectedBranchId : (auth.branchId || '')

  const refresh = useCallback(async () => {
    if (!auth.storeId) { setLoading(false); setFailed(true); return }
    if (!isOwner && !auth.branchId) { setLoading(false); return }
    setLoading(true)
    try {
      const [branchRows, catalogData, posRows] = await Promise.all([
        listStoreBranches(auth.storeId),
        listManagedProducts(auth.storeId),
        listPosTransactions(auth.storeId, isOwner ? (selectedBranchId || null) : auth.branchId),
      ])
      const activeBranches = branchRows.filter((b) => b.is_active)
      setBranches(activeBranches)
      const effectiveBranch = isOwner ? (selectedBranchId || activeBranches[0]?.id || '') : (auth.branchId || '')
      if (isOwner && !selectedBranchId && effectiveBranch) {
        setSelectedBranchId(effectiveBranch)
      }
      if (effectiveBranch) {
        const inv = await listInventory(auth.storeId, effectiveBranch)
        setBranchStocks(inv.stocks || [])
      } else {
        setBranchStocks([])
      }
      const variants = []
      for (const product of catalogData.products || []) {
        if (product.status !== 'PUBLISHED') continue
        for (const variant of product.variants || []) {
          if (!variant.is_active) continue
          variants.push({
            variant_id: variant.id,
            sku: variant.sku,
            product_name: product.name,
            unit_price: Number(variant.price_override ?? product.price),
          })
        }
      }
      setCatalogVariants(variants)
      setTransactions(posRows)
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [auth.branchId, auth.storeId, isOwner, selectedBranchId])

  useEffect(() => { void refresh() }, [refresh])

  const stockByVariant = useMemo(
    () => new Map(branchStocks.map((row) => [row.variant_id, Number(row.quantity)])),
    [branchStocks],
  )

  const addLineItem = () => {
    const qty = Number(pickerQty)
    const variant = catalogVariants.find((item) => item.variant_id === pickerVariantId)
    if (!variant || !Number.isInteger(qty) || qty < 1) {
      setStatus({ type: 'error', message: 'Chọn SKU hợp lệ và số lượng nguyên dương.' })
      return
    }
    setLineItems((current) => {
      const existing = current.find((row) => row.variant_id === variant.variant_id)
      if (existing) {
        return current.map((row) =>
          row.variant_id === variant.variant_id ? { ...row, quantity: row.quantity + qty } : row,
        )
      }
      return [...current, { ...variant, quantity: qty }]
    })
    setPickerVariantId('')
    setPickerQty('1')
    setStatus(null)
  }

  const draftSubtotal = lineItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0)
  const draftTotal = Math.max(0, draftSubtotal - (Number(form.discountAmount) || 0))

  const createDraft = async (event, autoSubmit = false) => {
    event.preventDefault()
    if (!activeBranchId) {
      setStatus({ type: 'error', message: 'Cần chọn chi nhánh trước khi lập giao dịch tại quầy.' })
      return
    }
    if (!lineItems.length) {
      setStatus({ type: 'error', message: 'Thêm ít nhất 1 sản phẩm vào hóa đơn tại quầy.' })
      return
    }
    setSaving(true)
    setStatus(null)
    try {
      const txId = await createPosTransactionDraft(auth.storeId, {
        branchId: activeBranchId,
        ...form,
        items: lineItems.map((item) => ({ variant_id: item.variant_id, quantity: item.quantity })),
      })
      if (autoSubmit) {
        await submitPosTransaction(txId)
      }
      setLineItems([])
      setForm({ customerName: 'Khách lẻ tại quầy', customerPhone: '', paymentRecordingMethod: 'CASH', paymentReference: '', discountAmount: '0', note: '' })
      setStatus({
        type: 'success',
        message: autoSubmit
          ? 'Đã tạo và gửi giao dịch chờ Quản lý chi nhánh / Chủ cửa hàng duyệt.'
          : 'Đã lưu nháp giao dịch tại quầy (chưa trừ tồn kho và chưa ghi nhận thanh toán).',
      })
      await refresh()
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Không thể lập giao dịch tại quầy.' })
    } finally {
      setSaving(false)
    }
  }

  const runAction = async (txId, actionFn, msg) => {
    setBusyId(txId)
    setStatus(null)
    try {
      await actionFn()
      setStatus({ type: 'success', message: msg })
      await refresh()
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Thao tác bị từ chối bởi máy chủ.' })
    } finally {
      setBusyId('')
    }
  }

  if (!isOwner && !auth.branchId) {
    return (
      <section className="workspace-page">
        <span className="workspace-kicker">Bán hàng tại quầy</span>
        <h1>Chưa phân công chi nhánh</h1>
        <p className="workspace-notice">Tài khoản cần được Chủ cửa hàng gán chi nhánh trước khi lập giao dịch tại quầy.</p>
      </section>
    )
  }

  return (
    <section className="workspace-page">
      <span className="workspace-kicker">Giao dịch tại quầy (tách biệt Checkout Online)</span>
      <h1>Bán hàng & Ghi nhận thanh toán tại quầy</h1>
      <p className="workspace-lead">
        Nhân viên lập nháp và gửi yêu cầu ghi nhận thanh toán. Thanh toán chỉ được xác nhận và tồn kho chi nhánh chỉ trừ trong giao dịch nguyên tử khi Quản lý chi nhánh cùng chi nhánh hoặc Chủ cửa hàng duyệt. Hệ thống không tự xác thực cổng thanh toán ngân hàng.
      </p>

      {loading ? <LoadingState /> : failed ? <ErrorState onRetry={refresh} /> : (
        <>
          <form className="workspace-panel commerce-editor" onSubmit={(event) => void createDraft(event, false)}>
            <h2><CreditCard size={18} /> Lập giao dịch tại quầy</h2>
            <div className="commerce-form-grid">
              <label className="field">
                <span className="field__label">Chi nhánh</span>
                <select
                  value={activeBranchId}
                  disabled={!isOwner}
                  onChange={(event) => setSelectedBranchId(event.target.value)}
                  required
                >
                  {!branches.length && <option value="">Không có chi nhánh hoạt động</option>}
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>
                  ))}
                </select>
              </label>
              <AuthField
                id="pos-customer"
                label="Tên khách hàng"
                value={form.customerName}
                onChange={(event) => setForm((old) => ({ ...old, customerName: event.target.value }))}
                maxLength={120}
              />
              <AuthField
                id="pos-phone"
                label="Số điện thoại (tùy chọn)"
                type="tel"
                value={form.customerPhone}
                onChange={(event) => setForm((old) => ({ ...old, customerPhone: event.target.value }))}
                maxLength={30}
              />
              <label className="field">
                <span className="field__label">Hình thức ghi nhận thanh toán</span>
                <select
                  value={form.paymentRecordingMethod}
                  onChange={(event) => setForm((old) => ({ ...old, paymentRecordingMethod: event.target.value }))}
                >
                  <option value="CASH">Tiền mặt tại quầy</option>
                  <option value="CARD_POS_TERMINAL">Máy quẹt thẻ tại quầy</option>
                  <option value="BANK_TRANSFER_MANUAL">Chuyển khoản đối soát thủ công</option>
                </select>
              </label>
              <AuthField
                id="pos-ref"
                label="Mã tham chiếu / biên lai (tùy chọn)"
                value={form.paymentReference}
                onChange={(event) => setForm((old) => ({ ...old, paymentReference: event.target.value }))}
                maxLength={120}
              />
              <AuthField
                id="pos-discount"
                label="Giảm giá tại quầy (₫)"
                type="number"
                min="0"
                step="1000"
                value={form.discountAmount}
                onChange={(event) => setForm((old) => ({ ...old, discountAmount: event.target.value }))}
              />
              <AuthField
                id="pos-note"
                label="Ghi chú"
                value={form.note}
                onChange={(event) => setForm((old) => ({ ...old, note: event.target.value }))}
                maxLength={500}
              />
            </div>

            <div className="pos-line-builder">
              <label className="field">
                <span className="field__label">Chọn SKU tại chi nhánh</span>
                <select value={pickerVariantId} onChange={(event) => setPickerVariantId(event.target.value)}>
                  <option value="">Chọn sản phẩm / SKU...</option>
                  {catalogVariants.map((variant) => {
                    const qty = stockByVariant.get(variant.variant_id) ?? 0
                    return (
                      <option key={variant.variant_id} value={variant.variant_id}>
                        {variant.sku} · {variant.product_name} · {formatPrice(variant.unit_price)} (Tồn chi nhánh: {qty})
                      </option>
                    )
                  })}
                </select>
              </label>
              <AuthField
                id="pos-picker-qty"
                label="Số lượng"
                type="number"
                min="1"
                max="999"
                step="1"
                value={pickerQty}
                onChange={(event) => setPickerQty(event.target.value)}
              />
              <button type="button" className="button button--outline" onClick={addLineItem}>
                <Plus size={15} /> Thêm dòng hàng
              </button>
            </div>

            {lineItems.length > 0 && (
              <div className="commerce-table-wrap">
                <table className="commerce-table">
                  <thead>
                    <tr>
                      <th>SKU</th>
                      <th>Sản phẩm</th>
                      <th>Tồn chi nhánh</th>
                      <th>SL</th>
                      <th>Đơn giá</th>
                      <th>Thành tiền</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {lineItems.map((item) => (
                      <tr key={item.variant_id}>
                        <td>{item.sku}</td>
                        <td>{item.product_name}</td>
                        <td>{stockByVariant.get(item.variant_id) ?? 0}</td>
                        <td>{item.quantity}</td>
                        <td>{formatPrice(item.unit_price)}</td>
                        <td><strong>{formatPrice(item.unit_price * item.quantity)}</strong></td>
                        <td>
                          <button
                            type="button"
                            className="commerce-icon-button"
                            aria-label={`Bỏ ${item.sku}`}
                            onClick={() => setLineItems((old) => old.filter((row) => row.variant_id !== item.variant_id))}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="pos-summary-line">
                  Tạm tính: <strong>{formatPrice(draftSubtotal)}</strong> · Dự kiến thu sau giảm: <strong>{formatPrice(draftTotal)}</strong>
                </p>
              </div>
            )}

            <StatusNotice value={status} />
            <div className="commerce-form-actions">
              <button type="submit" className="button button--outline" disabled={saving}>Lưu bản nháp</button>
              <button type="button" className="button button--primary" disabled={saving} onClick={(event) => void createDraft(event, true)}>
                {saving ? <LoaderCircle size={16} className="spin" /> : <ClipboardCheck size={16} />} Tạo & Gửi duyệt ngay
              </button>
            </div>
          </form>

          <section className="workspace-section">
            <h2>Danh sách giao dịch tại quầy ({transactions.length})</h2>
            <div className="commerce-record-list">
              {transactions.map((tx) => (
                <article className="commerce-order" key={tx.id}>
                  <header>
                    <div>
                      <strong>{tx.transaction_code} · Chi nhánh {tx.branch_name}</strong>
                      <span>
                        Tạo bởi {tx.creator_name} · {new Date(tx.created_at).toLocaleString('vi-VN')} ·{' '}
                        <span className={`status-badge status-badge--${tx.status.toLowerCase()}`}>
                          {REQUEST_STATUS_LABEL[tx.status] || tx.status}
                        </span>
                      </span>
                    </div>
                    <strong>{formatPrice(Number(tx.total_amount))}</strong>
                  </header>
                  <div className="commerce-order__items">
                    {(tx.items || []).map((item) => (
                      <div className="commerce-order-item" key={item.id}>
                        <p>
                          <span>{item.product_name} · {item.sku} × {item.quantity}</span>
                          <strong>{formatPrice(Number(item.line_total))}</strong>
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="commerce-order__shipping">
                    Khách: {tx.customer_name} {tx.customer_phone ? `· ${tx.customer_phone}` : ''} · Hình thức: {PAYMENT_METHOD_LABEL[tx.payment_recording_method] || tx.payment_recording_method}
                    {tx.payment_reference ? ` · Ref: ${tx.payment_reference}` : ''} ·{' '}
                    <strong>{tx.payment_recorded ? 'Đã ghi nhận thu tiền' : 'Chưa ghi nhận thu tiền'}</strong>
                  </p>
                  {tx.rejection_reason && (
                    <p className="workspace-form__status is-error">Lý do từ chối ({tx.rejector_name || 'Quản lý'}): {tx.rejection_reason}</p>
                  )}
                  <RequestHistoryTimeline history={tx.history} />
                  {tx.status === 'DRAFT' && (
                    <div className="commerce-form-actions">
                      <button type="button" className="button button--primary" disabled={busyId === tx.id} onClick={() => void runAction(tx.id, () => submitPosTransaction(tx.id), `Đã gửi duyệt ${tx.transaction_code}.`)}>
                        Gửi duyệt
                      </button>
                      <button type="button" className="button button--outline" disabled={busyId === tx.id} onClick={() => void runAction(tx.id, () => cancelPosTransaction(tx.id, 'Người lập hủy nháp'), `Đã hủy ${tx.transaction_code}.`)}>
                        Hủy
                      </button>
                    </div>
                  )}
                  {tx.status === 'PENDING_APPROVAL' && (
                    <div className="commerce-form-actions">
                      <button type="button" className="button button--outline" disabled={busyId === tx.id} onClick={() => void runAction(tx.id, () => cancelPosTransaction(tx.id, 'Hủy yêu cầu chờ duyệt'), `Đã hủy yêu cầu ${tx.transaction_code}.`)}>
                        Hủy yêu cầu
                      </button>
                    </div>
                  )}
                </article>
              ))}
              {!transactions.length && <p className="workspace-notice">Chưa có giao dịch tại quầy trong phạm vi này.</p>}
            </div>
          </section>
        </>
      )}
    </section>
  )
}

export function ApprovalQueuePage() {
  const auth = useAuth()
  const isOwner = auth.role === 'OWNER'
  const canApprovePos = auth.hasPermission(PERMISSION.posTransactionApprove)
  const canApproveStock = auth.hasPermission(PERMISSION.stockRequestApprove)
  const canCreateStockRequest = auth.hasPermission(PERMISSION.stockRequestCreate)

  const [branches, setBranches] = useState([])
  const [branchFilter, setBranchFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('PENDING_APPROVAL')
  const [posItems, setPosItems] = useState([])
  const [stockItems, setStockItems] = useState([])
  const [catalogVariants, setCatalogVariants] = useState([])
  const [restockForm, setRestockForm] = useState({ branchId: auth.branchId || '', supplierName: '', note: '', variantId: '', quantity: '10', lines: [] })
  const [rejectionReasons, setRejectionReasons] = useState({})
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [busyKey, setBusyKey] = useState('')
  const [status, setStatus] = useState(null)

  const refresh = useCallback(async () => {
    if (!auth.storeId) { setLoading(false); setFailed(true); return }
    if (!isOwner && !auth.branchId) { setLoading(false); return }
    setLoading(true)
    try {
      const effectiveBranch = isOwner ? (branchFilter || null) : auth.branchId
      const effectiveStatus = statusFilter === 'ALL' ? null : statusFilter
      const [branchRows, posRows, stockRows, catalogData] = await Promise.all([
        listStoreBranches(auth.storeId),
        listPosTransactions(auth.storeId, effectiveBranch, effectiveStatus),
        listStockRequests(auth.storeId, effectiveBranch, effectiveStatus),
        listManagedProducts(auth.storeId),
      ])
      const activeBranches = branchRows.filter((b) => b.is_active)
      setBranches(branchRows)
      if (!restockForm.branchId) {
        setRestockForm((old) => ({ ...old, branchId: isOwner ? (activeBranches[0]?.id || '') : (auth.branchId || '') }))
      }
      const variants = []
      for (const product of catalogData.products || []) {
        for (const variant of product.variants || []) {
          if (variant.is_active) {
            variants.push({ variant_id: variant.id, sku: variant.sku, product_name: product.name })
          }
        }
      }
      setCatalogVariants(variants)
      setPosItems(posRows)
      setStockItems(stockRows)
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [auth.branchId, auth.storeId, branchFilter, isOwner, restockForm.branchId, statusFilter])

  useEffect(() => { void refresh() }, [refresh])

  const addRestockLine = () => {
    const qty = Number(restockForm.quantity)
    const variant = catalogVariants.find((v) => v.variant_id === restockForm.variantId)
    if (!variant || !Number.isInteger(qty) || qty < 1) {
      setStatus({ type: 'error', message: 'Chọn SKU hợp lệ và số lượng nhập nguyên dương.' })
      return
    }
    setRestockForm((old) => {
      const exists = old.lines.find((line) => line.variant_id === variant.variant_id)
      const lines = exists
        ? old.lines.map((line) => line.variant_id === variant.variant_id ? { ...line, quantity: line.quantity + qty } : line)
        : [...old.lines, { ...variant, quantity: qty }]
      return { ...old, lines, variantId: '', quantity: '10' }
    })
    setStatus(null)
  }

  const submitNewRestockRequest = async (event, autoSubmit = true) => {
    event.preventDefault()
    const targetBranch = isOwner ? restockForm.branchId : auth.branchId
    if (!targetBranch || !restockForm.lines.length) {
      setStatus({ type: 'error', message: 'Chọn chi nhánh và ít nhất 1 SKU cần nhập hàng.' })
      return
    }
    setBusyKey('create-restock')
    setStatus(null)
    try {
      const reqId = await createStockRequestDraft(auth.storeId, {
        branchId: targetBranch,
        supplierName: restockForm.supplierName,
        note: restockForm.note,
        items: restockForm.lines.map((line) => ({ variant_id: line.variant_id, quantity: line.quantity })),
      })
      if (autoSubmit) {
        await submitStockRequest(reqId)
      }
      setRestockForm((old) => ({ ...old, supplierName: '', note: '', lines: [] }))
      setStatus({
        type: 'success',
        message: autoSubmit
          ? 'Đã tạo và gửi yêu cầu nhập hàng chờ Quản lý chi nhánh hoặc Chủ cửa hàng duyệt.'
          : 'Đã lưu nháp yêu cầu nhập hàng.',
      })
      await refresh()
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Không thể tạo yêu cầu nhập hàng.' })
    } finally {
      setBusyKey('')
    }
  }

  const executeDecision = async (key, fn, successMessage) => {
    setBusyKey(key)
    setStatus(null)
    try {
      await fn()
      setStatus({ type: 'success', message: successMessage })
      await refresh()
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Không thể xử lý yêu cầu (kiểm tra quyền, chống tự duyệt và tồn kho).' })
    } finally {
      setBusyKey('')
    }
  }

  if (!isOwner && !auth.branchId) {
    return (
      <section className="workspace-page">
        <span className="workspace-kicker">Phê duyệt nghiệp vụ</span>
        <h1>Chưa phân công chi nhánh</h1>
        <p className="workspace-notice">Tài khoản chưa được phân công chi nhánh làm việc.</p>
      </section>
    )
  }

  return (
    <section className="workspace-page">
      <span className="workspace-kicker">Phê duyệt & Nhập hàng chi nhánh</span>
      <h1>Hàng chờ duyệt giao dịch & nhập hàng</h1>
      <p className="workspace-lead">
        Luồng bắt buộc: Nháp → Chờ duyệt → Đã duyệt / Từ chối / Hủy → Hoàn tất. Khi duyệt trong transaction, máy chủ kiểm tra quyền theo chi nhánh, cấm nhân viên tự duyệt yêu cầu của mình và khóa bản ghi chống duyệt hai lần.
      </p>

      <div className="workspace-panel commerce-editor approval-filter-bar">
        {isOwner && (
          <label className="field">
            <span className="field__label">Lọc theo chi nhánh</span>
            <select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}>
              <option value="">Tất cả chi nhánh</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          <span className="field__label">Trạng thái</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="PENDING_APPROVAL">Chờ duyệt</option>
            <option value="DRAFT">Bản nháp</option>
            <option value="COMPLETED">Đã hoàn tất</option>
            <option value="REJECTED">Đã từ chối</option>
            <option value="CANCELLED">Đã hủy</option>
            <option value="ALL">Tất cả trạng thái</option>
          </select>
        </label>
      </div>

      {canCreateStockRequest && (
        <form className="workspace-panel commerce-editor" onSubmit={(event) => void submitNewRestockRequest(event, true)}>
          <h2><PackagePlus size={18} /> Lập yêu cầu nhập hàng chờ duyệt</h2>
          <div className="commerce-form-grid">
            <label className="field">
              <span className="field__label">Chi nhánh nhập</span>
              <select
                value={isOwner ? restockForm.branchId : (auth.branchId || '')}
                disabled={!isOwner}
                onChange={(event) => setRestockForm((old) => ({ ...old, branchId: event.target.value }))}
              >
                {branches.filter((b) => b.is_active).map((branch) => (
                  <option key={branch.id} value={branch.id}>{branch.name}</option>
                ))}
              </select>
            </label>
            <AuthField
              id="restock-supplier"
              label="Nhà cung cấp / nguồn nhập"
              value={restockForm.supplierName}
              onChange={(event) => setRestockForm((old) => ({ ...old, supplierName: event.target.value }))}
              maxLength={160}
            />
            <AuthField
              id="restock-note"
              label="Ghi chú phiếu nhập"
              value={restockForm.note}
              onChange={(event) => setRestockForm((old) => ({ ...old, note: event.target.value }))}
              maxLength={500}
            />
          </div>

          <div className="pos-line-builder">
            <label className="field">
              <span className="field__label">SKU cần nhập</span>
              <select value={restockForm.variantId} onChange={(event) => setRestockForm((old) => ({ ...old, variantId: event.target.value }))}>
                <option value="">Chọn SKU...</option>
                {catalogVariants.map((variant) => (
                  <option key={variant.variant_id} value={variant.variant_id}>
                    {variant.sku} · {variant.product_name}
                  </option>
                ))}
              </select>
            </label>
            <AuthField
              id="restock-qty"
              label="Số lượng nhập"
              type="number"
              min="1"
              max="10000"
              step="1"
              value={restockForm.quantity}
              onChange={(event) => setRestockForm((old) => ({ ...old, quantity: event.target.value }))}
            />
            <button type="button" className="button button--outline" onClick={addRestockLine}>
              <Plus size={15} /> Thêm SKU
            </button>
          </div>

          {restockForm.lines.length > 0 && (
            <div className="commerce-table-wrap">
              <table className="commerce-table">
                <thead>
                  <tr><th>SKU</th><th>Sản phẩm</th><th>Số lượng đề xuất</th><th /></tr>
                </thead>
                <tbody>
                  {restockForm.lines.map((line) => (
                    <tr key={line.variant_id}>
                      <td>{line.sku}</td>
                      <td>{line.product_name}</td>
                      <td><strong>+{line.quantity}</strong></td>
                      <td>
                        <button type="button" className="commerce-icon-button" aria-label={`Bỏ ${line.sku}`} onClick={() => setRestockForm((old) => ({ ...old, lines: old.lines.filter((r) => r.variant_id !== line.variant_id) }))}>
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="commerce-form-actions">
            <button type="button" className="button button--outline" disabled={busyKey === 'create-restock'} onClick={(event) => void submitNewRestockRequest(event, false)}>
              Lưu nháp
            </button>
            <button type="submit" className="button button--primary" disabled={busyKey === 'create-restock'}>
              Gửi yêu cầu nhập hàng
            </button>
          </div>
        </form>
      )}

      <StatusNotice value={status} />

      {loading ? <LoadingState /> : failed ? <ErrorState onRetry={refresh} /> : (
        <>
          <section className="workspace-section">
            <h2>1. Yêu cầu ghi nhận thanh toán tại quầy ({posItems.length})</h2>
            <div className="commerce-record-list">
              {posItems.map((tx) => {
                const isSelfCreated = tx.created_by === auth.user?.id
                const blockSelfReview = !isOwner && isSelfCreated
                const rejectReason = rejectionReasons[`pos-${tx.id}`] || ''
                return (
                  <article className="commerce-order" key={tx.id}>
                    <header>
                      <div>
                        <strong>{tx.transaction_code} · Chi nhánh {tx.branch_name}</strong>
                        <span>
                          Tạo bởi {tx.creator_name} · {new Date(tx.created_at).toLocaleString('vi-VN')} ·{' '}
                          <span className={`status-badge status-badge--${tx.status.toLowerCase()}`}>
                            {REQUEST_STATUS_LABEL[tx.status] || tx.status}
                          </span>
                        </span>
                      </div>
                      <strong>{formatPrice(Number(tx.total_amount))}</strong>
                    </header>
                    <div className="commerce-order__items">
                      {(tx.items || []).map((item) => (
                        <div className="commerce-order-item" key={item.id}>
                          <p>
                            <span>{item.product_name} · {item.sku} × {item.quantity}</span>
                            <strong>{formatPrice(Number(item.line_total))}</strong>
                          </p>
                        </div>
                      ))}
                    </div>
                    <p className="commerce-order__shipping">
                      {PAYMENT_METHOD_LABEL[tx.payment_recording_method] || tx.payment_recording_method}
                      {tx.payment_reference ? ` · Ref: ${tx.payment_reference}` : ''} ·{' '}
                      <strong>{tx.payment_recorded ? 'Đã ghi nhận thu tiền' : 'Chưa thu / Chờ duyệt'}</strong>
                      {tx.approver_name ? ` · Người duyệt: ${tx.approver_name}` : ''}
                    </p>
                    {tx.rejection_reason && (
                      <p className="workspace-form__status is-error">Lý do từ chối ({tx.rejector_name || 'Quản lý'}): {tx.rejection_reason}</p>
                    )}
                    <RequestHistoryTimeline history={tx.history} />

                    {tx.status === 'DRAFT' && (
                      <div className="commerce-form-actions">
                        <button type="button" className="button button--primary" disabled={busyKey === tx.id} onClick={() => void executeDecision(tx.id, () => submitPosTransaction(tx.id), `Đã gửi duyệt ${tx.transaction_code}.`)}>
                          Gửi duyệt
                        </button>
                        <button type="button" className="button button--outline" disabled={busyKey === tx.id} onClick={() => void executeDecision(tx.id, () => cancelPosTransaction(tx.id, 'Hủy bản nháp'), `Đã hủy ${tx.transaction_code}.`)}>
                          Hủy
                        </button>
                      </div>
                    )}

                    {tx.status === 'PENDING_APPROVAL' && canApprovePos && (
                      <div className="approval-decision-box">
                        {blockSelfReview ? (
                          <p className="workspace-form__hint">Bạn là người tạo yêu cầu này nên không thể tự duyệt (yêu cầu OWNER hoặc quản lý khác duyệt).</p>
                        ) : (
                          <>
                            <input
                              type="text"
                              className="approval-reason-input"
                              placeholder="Nhập lý do nếu từ chối (tối thiểu 3 ký tự)..."
                              value={rejectReason}
                              onChange={(event) => setRejectionReasons((old) => ({ ...old, [`pos-${tx.id}`]: event.target.value }))}
                            />
                            <div className="commerce-form-actions">
                              <button type="button" className="button button--primary" disabled={busyKey === tx.id} onClick={() => void executeDecision(tx.id, () => approvePosTransaction(tx.id), `Đã duyệt & ghi nhận thanh toán cho ${tx.transaction_code}.`)}>
                                <CheckCircle2 size={15} /> Duyệt & Ghi nhận thanh toán
                              </button>
                              <button
                                type="button"
                                className="button button--outline"
                                disabled={busyKey === tx.id || rejectReason.trim().length < 3}
                                onClick={() => void executeDecision(tx.id, () => rejectPosTransaction(tx.id, rejectReason), `Đã từ chối ${tx.transaction_code}.`)}
                              >
                                <XCircle size={15} /> Từ chối
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
              {!posItems.length && <p className="workspace-notice">Không có yêu cầu giao dịch tại quầy phù hợp bộ lọc.</p>}
            </div>
          </section>

          <section className="workspace-section">
            <h2>2. Yêu cầu nhập hàng chi nhánh ({stockItems.length})</h2>
            <div className="commerce-record-list">
              {stockItems.map((req) => {
                const isSelfCreated = req.created_by === auth.user?.id
                const blockSelfReview = !isOwner && isSelfCreated
                const rejectReason = rejectionReasons[`stock-${req.id}`] || ''
                return (
                  <article className="commerce-order" key={req.id}>
                    <header>
                      <div>
                        <strong>
                          {req.request_code} · Chi nhánh {req.branch_name}{' '}
                          <span className="commerce-pill">
                            {req.request_type === 'MANAGER_DIRECT_RESTOCK' ? 'Nhập trực tiếp' : 'Đề xuất nhập kho'}
                          </span>
                        </strong>
                        <span>
                          Tạo bởi {req.creator_name} · {new Date(req.created_at).toLocaleString('vi-VN')} ·{' '}
                          <span className={`status-badge status-badge--${req.status.toLowerCase()}`}>
                            {REQUEST_STATUS_LABEL[req.status] || req.status}
                          </span>
                        </span>
                      </div>
                    </header>
                    <div className="commerce-order__items">
                      {(req.items || []).map((item) => (
                        <div className="commerce-order-item" key={item.id}>
                          <p>
                            <span>{item.product_name} · {item.sku}</span>
                            <strong>+{item.quantity}</strong>
                          </p>
                        </div>
                      ))}
                    </div>
                    <p className="commerce-order__shipping">
                      {req.supplier_name ? `Nguồn nhập: ${req.supplier_name} · ` : ''}
                      {req.note || 'Không có ghi chú'}
                      {req.approver_name ? ` · Người duyệt/nhập: ${req.approver_name}` : ''}
                    </p>
                    {req.rejection_reason && (
                      <p className="workspace-form__status is-error">Lý do từ chối ({req.rejector_name || 'Quản lý'}): {req.rejection_reason}</p>
                    )}
                    <RequestHistoryTimeline history={req.history} />

                    {req.status === 'DRAFT' && (
                      <div className="commerce-form-actions">
                        <button type="button" className="button button--primary" disabled={busyKey === req.id} onClick={() => void executeDecision(req.id, () => submitStockRequest(req.id), `Đã gửi duyệt ${req.request_code}.`)}>
                          Gửi duyệt
                        </button>
                        <button type="button" className="button button--outline" disabled={busyKey === req.id} onClick={() => void executeDecision(req.id, () => cancelStockRequest(req.id, 'Hủy nháp'), `Đã hủy ${req.request_code}.`)}>
                          Hủy
                        </button>
                      </div>
                    )}

                    {req.status === 'PENDING_APPROVAL' && canApproveStock && (
                      <div className="approval-decision-box">
                        {blockSelfReview ? (
                          <p className="workspace-form__hint">Bạn là người tạo phiếu nhập này nên không thể tự duyệt.</p>
                        ) : (
                          <>
                            <input
                              type="text"
                              className="approval-reason-input"
                              placeholder="Nhập lý do nếu từ chối (tối thiểu 3 ký tự)..."
                              value={rejectReason}
                              onChange={(event) => setRejectionReasons((old) => ({ ...old, [`stock-${req.id}`]: event.target.value }))}
                            />
                            <div className="commerce-form-actions">
                              <button type="button" className="button button--primary" disabled={busyKey === req.id} onClick={() => void executeDecision(req.id, () => approveStockRequest(req.id), `Đã duyệt & cộng tồn kho cho ${req.request_code}.`)}>
                                <CheckCircle2 size={15} /> Duyệt & Cộng tồn kho
                              </button>
                              <button
                                type="button"
                                className="button button--outline"
                                disabled={busyKey === req.id || rejectReason.trim().length < 3}
                                onClick={() => void executeDecision(req.id, () => rejectStockRequest(req.id, rejectReason), `Đã từ chối ${req.request_code}.`)}
                              >
                                <XCircle size={15} /> Từ chối
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
              {!stockItems.length && <p className="workspace-notice">Không có yêu cầu nhập hàng phù hợp bộ lọc.</p>}
            </div>
          </section>
        </>
      )}
    </section>
  )
}

export function RevenueReportPage() {
  const auth = useAuth()
  const isOwner = auth.role === 'OWNER'
  const [from, setFrom] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 29); return d.toLocaleDateString('en-CA') })
  const [to, setTo] = useState(() => new Date().toLocaleDateString('en-CA'))
  const [branchId, setBranchId] = useState('')
  const [branches, setBranches] = useState([])
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [status, setStatus] = useState(null)

  const runReport = useCallback(async (event) => {
    event?.preventDefault()
    if (!auth.storeId || !from || !to || from > to) {
      setStatus({ type: 'error', message: 'Chọn khoảng ngày hợp lệ.' })
      return
    }
    setLoading(true)
    setStatus(null)
    const start = new Date(`${from}T00:00:00+07:00`).toISOString()
    const endDate = new Date(`${to}T00:00:00+07:00`)
    endDate.setUTCDate(endDate.getUTCDate() + 1)
    try {
      const [branchRows, reportPayload] = await Promise.all([
        listStoreBranches(auth.storeId),
        loadRevenueReport(auth.storeId, start, endDate.toISOString(), isOwner ? (branchId || null) : auth.branchId),
      ])
      setBranches(branchRows)
      setReport(reportPayload)
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [auth.branchId, auth.storeId, branchId, from, isOwner, to])

  useEffect(() => { void runReport() }, [runReport])

  const summary = report?.summary || {}
  const branchRows = report?.branches || []
  const dailyRows = report?.daily || []
  const definitions = report?.definitions || {}

  return (
    <section className="workspace-page">
      <span className="workspace-kicker">{isOwner ? 'Chủ cửa hàng · Báo cáo tài chính' : `Quản lý chi nhánh ${auth.branchName || ''}`}</span>
      <h1>Báo cáo doanh thu</h1>
      <p className="workspace-lead">
        Nguồn dữ liệu duy nhất từ RPC `get_store_revenue_report` (múi giờ Việt Nam Asia/Ho_Chi_Minh). Tổng hợp giao dịch thật theo ngày và chi nhánh, không tính trùng qua lịch sử trạng thái.
      </p>

      <form className="workspace-panel commerce-editor report-filter" onSubmit={runReport}>
        <AuthField id="report-from" label="Từ ngày" type="date" value={from} onChange={(event) => setFrom(event.target.value)} required />
        <AuthField id="report-to" label="Đến ngày" type="date" value={to} onChange={(event) => setTo(event.target.value)} required />
        {isOwner ? (
          <label className="field">
            <span className="field__label">Chi nhánh</span>
            <select value={branchId} onChange={(event) => setBranchId(event.target.value)}>
              <option value="">Toàn cửa hàng (so sánh các chi nhánh)</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>
              ))}
            </select>
          </label>
        ) : (
          <label className="field">
            <span className="field__label">Phạm vi chi nhánh</span>
            <input value={auth.branchName || 'Chi nhánh được phân công'} disabled readOnly />
          </label>
        )}
        <button className="button button--primary" type="submit">Xem báo cáo</button>
      </form>

      <StatusNotice value={status} />

      {loading ? <LoadingState label="Đang tổng hợp báo cáo doanh thu..." /> : failed ? (
        <ErrorState message="Không tải được báo cáo. Kiểm tra quyền report.revenue.view và phạm vi chi nhánh." onRetry={runReport} />
      ) : (
        <>
          {report?.profit_notice && (
            <p className="workspace-notice">{report.profit_notice}</p>
          )}

          <div className="workspace-card-grid">
            <article className="workspace-card">
              <span className="workspace-card__icon"><Store size={20} /></span>
              <h3>Đơn hàng & POS hợp lệ</h3>
              <strong>{Number(summary.valid_orders_count || 0).toLocaleString('vi-VN')}</strong>
              <p>Online: {summary.online_orders_count || 0} · Tại quầy hoàn tất: {summary.pos_transactions_count || 0}</p>
            </article>
            <article className="workspace-card">
              <span className="workspace-card__icon"><CreditCard size={20} /></span>
              <h3>Doanh thu bán hàng (gộp)</h3>
              <strong>{formatPrice(Number(summary.gross_sales || 0))}</strong>
              <p>Trước giảm giá & hoàn/hủy. Giảm giá: {formatPrice(Number(summary.discount_total || 0))}</p>
            </article>
            <article className="workspace-card">
              <span className="workspace-card__icon"><XCircle size={20} /></span>
              <h3>Hoàn / Hủy</h3>
              <strong>{formatPrice(Number(summary.cancelled_refunded_amount || 0))}</strong>
              <p>{summary.cancelled_refunded_count || 0} đơn đã hủy hoặc hoàn tiền trong kỳ.</p>
            </article>
            <article className="workspace-card">
              <span className="workspace-card__icon"><CheckCircle2 size={20} /></span>
              <h3>Doanh thu thuần</h3>
              <strong>{formatPrice(Number(summary.net_revenue || 0))}</strong>
              <p>Đã thu thực tế: {formatPrice(Number(summary.collected_amount || 0))} · COD chờ thu: {formatPrice(Number(summary.uncollected_online_cod || 0))}</p>
            </article>
          </div>

          <section className="workspace-section">
            <h2>{isOwner ? 'Tổng hợp theo chi nhánh' : 'Số liệu chi nhánh của bạn'}</h2>
            <div className="commerce-table-wrap">
              <table className="commerce-table">
                <thead>
                  <tr>
                    <th>Chi nhánh</th>
                    <th>Đơn hợp lệ (Online / POS)</th>
                    <th>Doanh thu gộp</th>
                    <th>Giảm giá</th>
                    <th>Hoàn / Hủy</th>
                    <th>Doanh thu thuần</th>
                    <th>Số tiền đã thu</th>
                  </tr>
                </thead>
                <tbody>
                  {branchRows.map((row) => (
                    <tr key={row.branch_id || row.branch_code}>
                      <td><strong>{row.branch_name}</strong> <small>({row.branch_code})</small></td>
                      <td>{row.valid_orders_count} ({row.online_orders_count} / {row.pos_transactions_count})</td>
                      <td>{formatPrice(Number(row.gross_sales))}</td>
                      <td>{formatPrice(Number(row.discount_total))}</td>
                      <td>{formatPrice(Number(row.cancelled_refunded_amount))} ({row.cancelled_refunded_count})</td>
                      <td><strong>{formatPrice(Number(row.net_revenue))}</strong></td>
                      <td>{formatPrice(Number(row.collected_amount))}</td>
                    </tr>
                  ))}
                  {!branchRows.length && <tr><td colSpan="7">Không có dữ liệu chi nhánh trong khoảng ngày này.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="workspace-section">
            <h2>Chi tiết theo ngày ({report?.timezone || 'Asia/Ho_Chi_Minh'})</h2>
            <div className="commerce-table-wrap">
              <table className="commerce-table">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Đơn hợp lệ</th>
                    <th>Đơn hủy/hoàn</th>
                    <th>Doanh thu gộp</th>
                    <th>Giảm giá</th>
                    <th>Hoàn/hủy</th>
                    <th>Doanh thu thuần</th>
                    <th>Đã thực thu</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyRows.map((row) => (
                    <tr key={row.report_day}>
                      <td>{new Date(`${row.report_day}T00:00:00`).toLocaleDateString('vi-VN')}</td>
                      <td>{row.valid_orders_count} ({row.online_orders_count} + {row.pos_transactions_count})</td>
                      <td>{row.cancelled_refunded_count}</td>
                      <td>{formatPrice(Number(row.gross_sales))}</td>
                      <td>{formatPrice(Number(row.discount_total))}</td>
                      <td>{formatPrice(Number(row.cancelled_refunded_amount))}</td>
                      <td><strong>{formatPrice(Number(row.net_revenue))}</strong></td>
                      <td>{formatPrice(Number(row.collected_amount))}</td>
                    </tr>
                  ))}
                  {!dailyRows.length && <tr><td colSpan="8">Không có giao dịch phát sinh trong khoảng ngày đã chọn.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          {Object.keys(definitions).length > 0 && (
            <details className="workspace-panel report-definitions">
              <summary>Định nghĩa chỉ số & thời điểm ghi nhận (Asia/Ho_Chi_Minh)</summary>
              <ul>
                {Object.entries(definitions).map(([key, desc]) => (
                  <li key={key}><strong>{key}:</strong> {desc}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  )
}
