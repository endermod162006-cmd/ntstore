import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowRight, CheckCircle2, LoaderCircle, PackageCheck, Plus, RotateCcw, Save, Star, Trash2, WandSparkles, Warehouse } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { PERMISSION } from '../auth/permissions'
import { formatPrice } from '../data/products'
import { checkoutCart, findActiveCartForCustomer, loadCart } from '../services/cartService'
import {
  adjustInventory,
  createProductReview,
  createProductVariant,
  deleteProductImage,
  listAddresses,
  listCategories,
  listInventory,
  listManagedProducts,
  listOrders,
  recordCodOrderPayment,
  removeAddress,
  saveAddress,
  saveCategory,
  saveProduct,
  setDefaultAddress,
  setOrderStatus,
  uploadProductImage,
} from '../services/commerceService'
import {
  allocateAllLegacyInventoryToBranch,
  allocateLegacyInventoryToBranch,
  directRestockBranchInventory,
  listPublicBranches,
  listStoreBranches,
} from '../services/managementService'
import { AuthField } from '../components/AuthField'
import { ProductImageUploadField } from '../components/image-studio/ProductImageUploadField'
import { isValidPhone } from '../utils/authValidation'
import { buildProductCode, buildSkuCode, slugFromName } from '../utils/productCode'

function Status({ value }) {
  if (!value) return null
  return <p className={`workspace-form__status is-${value.type}`} role={value.type === 'error' ? 'alert' : 'status'}>{value.message}</p>
}

function Loading({ label = 'Đang tải dữ liệu...' }) {
  return <p className="commerce-loading"><LoaderCircle size={17} className="spin" aria-hidden="true" /> {label}</p>
}

function DataError({ onRetry }) {
  return <div className="workspace-panel commerce-error"><p>Không tải được dữ liệu. Kiểm tra cấu hình Supabase, migration và quyền truy cập.</p><button className="button button--outline" type="button" onClick={onRetry}><RotateCcw size={15} /> Thử lại</button></div>
}

const initialProduct = { name: '', slug: '', productCode: '', categoryId: '', description: '', price: '', compareAtPrice: '', status: 'DRAFT' }

export function ProductsManager() {
  const auth = useAuth()
  const [data, setData] = useState({ store: null, categories: [], products: [] })
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [codeEdited, setCodeEdited] = useState(false)
  const [skuEdited, setSkuEdited] = useState(false)
  const [values, setValues] = useState(initialProduct)
  const [pendingImage, setPendingImage] = useState(null)
  const [variantValues, setVariantValues] = useState({ sku: '', attributes: 'size: M, color: trắng', priceOverride: '' })
  const [status, setStatus] = useState(null)
  const [variantStatus, setVariantStatus] = useState(null)
  const [saving, setSaving] = useState(false)
  const canCreate = auth.hasPermission(PERMISSION.productCreate)
  const canUpdate = auth.hasPermission(PERMISSION.productUpdate)
  const canChangePrice = auth.hasPermission(PERMISSION.productPriceUpdate)
  const existingProductCodes = useMemo(
    () => data.products.filter((item) => item.id !== editing).map((item) => item.product_code).filter(Boolean),
    [data.products, editing],
  )
  const editingProduct = useMemo(
    () => data.products.find((item) => item.id === editing) || null,
    [data.products, editing],
  )
  const existingSkus = useMemo(
    () => data.products.flatMap((item) => item.variants.map((variant) => variant.sku)),
    [data.products],
  )
  const categorySlugFor = (categoryId) => data.categories.find((category) => category.id === categoryId)?.slug || ''
  const categorySelectGroups = useMemo(() => {
    const active = data.categories.filter((category) => category.is_active)
    const byId = new Map(active.map((category) => [category.id, category]))
    const roots = active.filter((category) => category.level === 1 || !category.parent_id)
    const level2 = active.filter((category) => category.level === 2)
    const level3 = active.filter((category) => category.level === 3)
    if (!level3.length) {
      return [{ key: 'all', label: 'Danh mục', items: active }]
    }
    const groups = level2.map((group) => {
      const root = byId.get(group.parent_id)
      const items = level3.filter((item) => item.parent_id === group.id)
      return {
        key: group.id,
        label: root ? `${root.name} › ${group.name}` : group.name,
        items,
      }
    }).filter((group) => group.items.length > 0)
    const currentEditingCategory = active.find((category) => category.id === values.categoryId)
    if (currentEditingCategory && currentEditingCategory.level !== 3) {
      groups.unshift({
        key: 'root-legacy',
        label: 'Danh mục gốc (đang gán)',
        items: roots.filter((root) => root.id === currentEditingCategory.id),
      })
    }
    return groups
  }, [data.categories, values.categoryId])

  const refresh = async () => {
    if (!auth.storeId) { setLoading(false); setFailed(true); return }
    setLoading(true)
    try { setData(await listManagedProducts(auth.storeId)); setFailed(false) }
    catch { setFailed(true) }
    finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [auth.storeId])

  const openCreateForm = () => {
    const firstCategory = data.categories.find((category) => category.is_active && category.level === 3)
      || data.categories.find((category) => category.is_active)
      || data.categories[0]
    const categoryId = firstCategory?.id || ''
    const suggestedCode = buildProductCode({
      categorySlug: firstCategory?.slug || '',
      productName: '',
      existingCodes: data.products.map((item) => item.product_code).filter(Boolean),
    })
    setEditing(null)
    setFormOpen(true)
    setCodeEdited(false)
    setSkuEdited(false)
    setValues({ ...initialProduct, categoryId, productCode: suggestedCode })
    setPendingImage(null)
    setVariantStatus(null)
    setStatus(null)
  }

  const startEdit = (product) => {
    const productCode = product.product_code || buildProductCode({
      categorySlug: categorySlugFor(product.category_id),
      productName: product.name,
      existingCodes: data.products.filter((item) => item.id !== product.id).map((item) => item.product_code).filter(Boolean),
    })
    setEditing(product.id)
    setFormOpen(true)
    setCodeEdited(Boolean(product.product_code))
    setSkuEdited(false)
    setPendingImage(null)
    setValues({
      name: product.name,
      slug: product.slug,
      productCode,
      categoryId: product.category_id,
      description: product.description,
      price: String(product.price),
      compareAtPrice: product.compare_at_price == null ? '' : String(product.compare_at_price),
      status: product.status,
    })
    setVariantValues({
      sku: buildSkuCode({ productCode, productSlug: product.slug, attributesText: 'size: M, color: trắng', existingSkus }),
      attributes: 'size: M, color: trắng',
      priceOverride: '',
    })
    setVariantStatus(null)
    setStatus(null)
  }
  const resetForm = () => {
    setEditing(null)
    setFormOpen(false)
    setCodeEdited(false)
    setSkuEdited(false)
    setPendingImage(null)
    setValues(initialProduct)
    setVariantStatus(null)
    setStatus(null)
  }

  const regenerateProductCode = () => {
    const nextCode = buildProductCode({
      categorySlug: categorySlugFor(values.categoryId),
      productName: values.name,
      existingCodes: existingProductCodes,
    })
    setCodeEdited(true)
    setValues((old) => ({ ...old, productCode: nextCode }))
    if (!skuEdited) {
      setVariantValues((old) => ({
        ...old,
        sku: buildSkuCode({ productCode: nextCode, productSlug: values.slug, attributesText: old.attributes, existingSkus }),
      }))
    }
  }

  const regenerateSkuCode = () => {
    const nextSku = buildSkuCode({
      productCode: values.productCode,
      productSlug: values.slug,
      attributesText: variantValues.attributes,
      existingSkus,
    })
    setSkuEdited(true)
    setVariantValues((old) => ({ ...old, sku: nextSku }))
  }

  const submitProduct = async (event) => {
    event.preventDefault()
    if (!auth.storeId) return
    setSaving(true); setStatus(null)
    try {
      const saved = await saveProduct(auth.storeId, values, editing)
      const isEditing = Boolean(editing)

      let imageWarning = ''
      if (pendingImage?.file && saved?.id) {
        try {
          await uploadProductImage({
            storeId: auth.storeId,
            productId: saved.id,
            file: pendingImage.file,
            altText: saved.name || values.name,
            sortOrder: editingProduct?.images?.length || 0,
          })
          setPendingImage(null)
        } catch (uploadError) {
          imageWarning = uploadError?.message || 'Chưa tải được ảnh lên Storage.'
        }
      }

      if (imageWarning) {
        setStatus({
          type: 'error',
          message: `Đã lưu thông tin sản phẩm (${saved?.product_code || values.productCode}), nhưng ${imageWarning}`,
        })
      } else {
        setStatus({
          type: 'success',
          message: isEditing
            ? 'Đã cập nhật sản phẩm.'
            : `Đã tạo sản phẩm (${saved?.product_code || values.productCode}). Bạn có thể thêm mã SKU ngay bên dưới.`,
        })
      }

      if (!isEditing && saved?.id) {
        setEditing(saved.id)
        setSkuEdited(false)
        setVariantValues((old) => ({
          ...old,
          sku: buildSkuCode({
            productCode: saved.product_code || values.productCode,
            productSlug: saved.slug || values.slug,
            attributesText: old.attributes,
            existingSkus,
          }),
        }))
      }
      await refresh()
    } catch {
      setStatus({ type: 'error', message: 'Không thể lưu sản phẩm. Kiểm tra mã sản phẩm, slug (không trùng), danh mục, quyền giá và trạng thái.' })
    } finally { setSaving(false) }
  }

  const handleDeleteSavedImage = async (image) => {
    if (!image?.id) return
    setSaving(true); setStatus(null)
    try {
      await deleteProductImage({ imageId: image.id, storagePath: image.storage_path })
      setStatus({ type: 'success', message: 'Đã xóa ảnh sản phẩm.' })
      await refresh()
    } catch {
      setStatus({ type: 'error', message: 'Không thể xóa ảnh sản phẩm. Kiểm tra quyền hoặc chính sách Storage.' })
    } finally { setSaving(false) }
  }

  const submitVariant = async (event) => {
    event.preventDefault()
    if (!editing) return
    setSaving(true); setVariantStatus(null)
    try {
      const createdSku = variantValues.sku.trim().toUpperCase()
      await createProductVariant(editing, variantValues)
      setSkuEdited(false)
      const nextAttributes = 'size: L, color: trắng'
      setVariantValues({
        sku: buildSkuCode({
          productCode: values.productCode,
          productSlug: values.slug,
          attributesText: nextAttributes,
          existingSkus: [...existingSkus, createdSku],
        }),
        attributes: nextAttributes,
        priceOverride: '',
      })
      setVariantStatus({ type: 'success', message: `Đã thêm SKU ${createdSku}; tồn kho khởi tạo bằng 0.` })
      await refresh()
    } catch {
      setVariantStatus({ type: 'error', message: 'Không thể thêm SKU. Mã SKU phải duy nhất và giá phải hợp lệ.' })
    } finally { setSaving(false) }
  }

  return (
    <section className="workspace-page">
      <span className="workspace-kicker">Catalog cửa hàng</span><h1>Sản phẩm</h1>
      <p className="workspace-lead">Tạo sản phẩm kèm mã sản phẩm và sinh mã SKU theo màu/size. Sản phẩm được giới hạn theo store và kiểm tra bởi PostgreSQL.</p>
      {loading ? <Loading /> : failed ? <DataError onRetry={refresh} /> : <>
        <div className="commerce-toolbar"><span>{data.products.length} sản phẩm</span>{canCreate && !formOpen && <button className="button button--primary" type="button" onClick={openCreateForm}><Plus size={16} /> Tạo sản phẩm</button>}</div>
        {formOpen && ((editing && canUpdate) || (!editing && canCreate)) && <form className="workspace-panel commerce-editor" onSubmit={submitProduct}>
          <h2>{editing ? 'Chỉnh sửa sản phẩm' : 'Sản phẩm mới'}</h2>
          <div className="commerce-form-grid">
            <AuthField
              id="product-name"
              label="Tên sản phẩm"
              value={values.name}
              onChange={(event) => {
                const nextName = event.target.value
                setValues((old) => {
                  const nextSlug = editing ? old.slug : slugFromName(nextName)
                  const nextCode = !editing && !codeEdited
                    ? buildProductCode({ categorySlug: categorySlugFor(old.categoryId), productName: nextName, existingCodes: existingProductCodes })
                    : old.productCode
                  return { ...old, name: nextName, slug: nextSlug, productCode: nextCode }
                })
              }}
              required
              maxLength={180}
            />
            <div className="commerce-code-group">
              <AuthField
                id="product-code"
                label="Mã sản phẩm"
                placeholder="VD: NU-ATB-01"
                value={values.productCode}
                onChange={(event) => {
                  setCodeEdited(true)
                  setValues((old) => ({ ...old, productCode: event.target.value.toUpperCase() }))
                }}
                required
                pattern="[A-Z0-9][A-Z0-9_-]{1,39}"
                maxLength={40}
              />
              <button type="button" className="button button--outline commerce-code-btn" onClick={regenerateProductCode}>
                <WandSparkles size={15} /> Tạo mã
              </button>
            </div>
            <AuthField id="product-slug" label="Slug" value={values.slug} onChange={(event) => setValues((old) => ({ ...old, slug: event.target.value }))} required pattern="[a-z0-9]+(-[a-z0-9]+)*" />
            <label className="field"><span className="field__label">Loại sản phẩm (danh mục cố định)</span><select value={values.categoryId} onChange={(event) => {
              const nextCategoryId = event.target.value
              setValues((old) => ({
                ...old,
                categoryId: nextCategoryId,
                productCode: !editing && !codeEdited
                  ? buildProductCode({ categorySlug: categorySlugFor(nextCategoryId), productName: old.name, existingCodes: existingProductCodes })
                  : old.productCode,
              }))
            }} required><option value="">Chọn loại sản phẩm</option>{categorySelectGroups.map((group) => <optgroup key={group.key} label={group.label}>{group.items.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</optgroup>)}</select></label>
            <AuthField id="product-price" label="Giá bán (₫)" type="number" min="1" step="1000" value={values.price} onChange={(event) => setValues((old) => ({ ...old, price: event.target.value }))} required disabled={editing && !canChangePrice} />
            <AuthField id="product-compare-price" label="Giá niêm yết (₫)" type="number" min={values.price || '1'} step="1000" value={values.compareAtPrice} onChange={(event) => setValues((old) => ({ ...old, compareAtPrice: event.target.value }))} disabled={editing && !canChangePrice} />
            <label className="field"><span className="field__label">Trạng thái</span><select value={values.status} onChange={(event) => setValues((old) => ({ ...old, status: event.target.value }))}><option value="DRAFT">Bản nháp</option><option value="PUBLISHED">Đang đăng</option>{auth.hasPermission(PERMISSION.productArchive) && <option value="ARCHIVED">Đã lưu trữ</option>}</select></label>
            <ProductImageUploadField
              value={pendingImage}
              onChange={setPendingImage}
              existingImages={editingProduct?.images || []}
              onRemoveExisting={canUpdate ? handleDeleteSavedImage : undefined}
              shopId={data.store?.slug || 'tclothes'}
              shopConfig={data.store?.name ? { shopName: data.store.name } : undefined}
              accessToken={auth.session?.access_token || ''}
              disabled={saving}
            />
            <label className="field commerce-form-wide"><span className="field__label">Mô tả</span><textarea rows={3} maxLength={5000} value={values.description} onChange={(event) => setValues((old) => ({ ...old, description: event.target.value }))} /></label>
          </div>
          <Status value={status} />
          <div className="commerce-form-actions"><button className="button button--primary" type="submit" disabled={saving || !data.categories.length}><Save size={16} /> Lưu sản phẩm</button><button className="button button--outline" type="button" onClick={resetForm}>Đóng</button></div>
        </form>}
        {editing && <form className="workspace-panel commerce-editor commerce-variant-form" onSubmit={submitVariant}>
          <h2>Thêm SKU / biến thể</h2>
          <p className="workspace-form__hint">Thuộc tính theo dạng `size: M, color: xanh`. Mã SKU tự gợi ý từ mã sản phẩm và thuộc tính; SKU mới có tồn ban đầu 0 (nhập số lượng tại mục Tồn kho).</p>
          {editingProduct?.variants?.length > 0 && (
            <div className="commerce-sku-list" aria-label="Danh sách SKU hiện có">
              {editingProduct.variants.map((variant) => (
                <span className="commerce-sku-chip" key={variant.id}>
                  <strong>{variant.sku}</strong>
                  <small>{Object.entries(variant.attributes || {}).map(([k, v]) => `${k}: ${v}`).join(' · ')}</small>
                </span>
              ))}
            </div>
          )}
          <div className="commerce-form-grid">
            <div className="commerce-code-group">
              <AuthField id="variant-sku" label="SKU" value={variantValues.sku} onChange={(event) => { setSkuEdited(true); setVariantValues((old) => ({ ...old, sku: event.target.value.toUpperCase() })) }} required maxLength={80} />
              <button type="button" className="button button--outline commerce-code-btn" onClick={regenerateSkuCode}>
                <WandSparkles size={15} /> Tạo SKU
              </button>
            </div>
            <AuthField
              id="variant-attributes"
              label="Thuộc tính"
              value={variantValues.attributes}
              onChange={(event) => {
                const nextAttributes = event.target.value
                setVariantValues((old) => ({
                  ...old,
                  attributes: nextAttributes,
                  sku: skuEdited ? old.sku : buildSkuCode({ productCode: values.productCode, productSlug: values.slug, attributesText: nextAttributes, existingSkus }),
                }))
              }}
              required
            />
            <AuthField id="variant-price" label="Giá riêng (tùy chọn)" type="number" min="1" step="1000" value={variantValues.priceOverride} onChange={(event) => setVariantValues((old) => ({ ...old, priceOverride: event.target.value }))} disabled={!canChangePrice} />
          </div>
          <Status value={variantStatus} />
          <div className="commerce-form-actions"><button className="button button--outline" type="submit" disabled={saving}><Plus size={15} /> Thêm SKU</button></div>
        </form>}
        {data.products.length ? <div className="commerce-record-list">{data.products.map((product) => <article className="commerce-record" key={product.id}><div className="commerce-record__main commerce-record__main--with-thumb">{product.images?.[0]?.url && <img className="commerce-product-thumb" src={product.images[0].url} alt={product.images[0].alt_text || product.name} />}<div className="commerce-record__copy"><strong>{product.name} {product.product_code && <span className="commerce-pill">{product.product_code}</span>}</strong><span>{product.categoryPath || product.category?.name || 'Chưa phân loại'} · {product.slug}</span><span>{formatPrice(Number(product.price))} · {product.status === 'PUBLISHED' ? 'Đang đăng' : product.status === 'ARCHIVED' ? 'Đã lưu trữ' : 'Bản nháp'}</span><small>{product.variants.length ? `SKU: ${product.variants.map((variant) => variant.sku).join(', ')}` : '0 SKU'} · {product.images?.length ? `${product.images.length} ảnh` : 'Chưa có ảnh'} · {product.description || 'Chưa có mô tả'}</small></div></div>{canUpdate && <button className="button button--outline" type="button" onClick={() => startEdit(product)}>Chỉnh sửa</button>}</article>)}</div> : <div className="workspace-panel commerce-empty"><PackageCheck size={23} /><p>Chưa có sản phẩm. Tạo sản phẩm và SKU để bắt đầu.</p></div>}
      </>}
    </section>
  )
}

export function CategoriesManager() {
  const auth = useAuth()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState(null)
  const [search, setSearch] = useState('')
  const [values, setValues] = useState({ name: '', slug: '', description: '', isActive: true, isFixed: true })
  const [status, setStatus] = useState(null)
  const [saving, setSaving] = useState(false)
  const refresh = async () => {
    setLoading(true)
    try { setItems(await listCategories(auth.storeId)); setFailed(false) }
    catch { setFailed(true) }
    finally { setLoading(false) }
  }
  useEffect(() => { if (auth.storeId) void refresh(); else setLoading(false) }, [auth.storeId])
  const edit = (item) => {
    setEditing(item.id)
    setValues({
      name: item.name,
      slug: item.slug,
      description: item.description || '',
      isActive: item.is_active,
      isFixed: Boolean(item.is_fixed),
    })
    setStatus(null)
  }
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setStatus(null)
    try {
      await saveCategory(auth.storeId, values, editing, { fixedOnly: values.isFixed })
      setStatus({ type: 'success', message: 'Đã cập nhật mô tả danh mục.' }); setEditing(null); setValues({ name: '', slug: '', description: '', isActive: true, isFixed: true }); await refresh()
    } catch { setStatus({ type: 'error', message: 'Không thể cập nhật danh mục. Cấu trúc danh mục cố định được khóa ở máy chủ.' }) }
    finally { setSaving(false) }
  }

  const normalizedQuery = search.trim().toLocaleLowerCase('vi')
  const roots = useMemo(() => items.filter((item) => item.level === 1 || !item.parent_id), [items])
  const groups = useMemo(() => items.filter((item) => item.level === 2), [items])
  const productTypes = useMemo(() => items.filter((item) => item.level === 3), [items])
  const filteredRoots = useMemo(() => {
    return roots.map((root) => {
      const childGroups = groups.filter((group) => group.parent_id === root.id).map((group) => {
        const leafItems = productTypes.filter((leaf) => leaf.parent_id === group.id)
        const matchingLeaves = !normalizedQuery
          ? leafItems
          : leafItems.filter((leaf) => `${root.name} ${group.name} ${leaf.name} ${leaf.slug}`.toLocaleLowerCase('vi').includes(normalizedQuery))
        const groupMatched = !normalizedQuery || `${root.name} ${group.name} ${group.slug}`.toLocaleLowerCase('vi').includes(normalizedQuery)
        return { ...group, items: groupMatched && !matchingLeaves.length ? leafItems : matchingLeaves }
      }).filter((group) => group.items.length > 0 || (!normalizedQuery && root))
      return { ...root, groups: childGroups }
    }).filter((root) => root.groups.length > 0 || !normalizedQuery)
  }, [roots, groups, productTypes, normalizedQuery])

  return (
    <section className="workspace-page">
      <span className="workspace-kicker">Catalog cửa hàng</span>
      <h1>Danh mục cố định</h1>
      <p className="workspace-lead">Hệ thống sử dụng cấu trúc phân cấp cố định trên cả local và Supabase: {roots.length} danh mục chính · {groups.length} nhóm loại đồ · {productTypes.length} loại sản phẩm. Cấu trúc và tên được khóa tại database để đồng bộ toàn bộ website.</p>
      {loading ? <Loading /> : failed ? <DataError onRetry={refresh} /> : <>
        <Status value={status} />
        {editing && (
          <form className="workspace-panel commerce-editor" onSubmit={submit}>
            <h2>Cập nhật mô tả danh mục</h2>
            <div className="commerce-form-grid">
              <AuthField id="category-name" label="Tên danh mục (cố định)" value={values.name} onChange={() => {}} disabled />
              <AuthField id="category-slug" label="Slug (cố định)" value={values.slug} onChange={() => {}} disabled />
              <label className="field commerce-form-wide">
                <span className="field__label">Mô tả hiển thị</span>
                <textarea value={values.description} onChange={(event) => setValues((old) => ({ ...old, description: event.target.value }))} maxLength={1000} rows={2} />
              </label>
            </div>
            <div className="commerce-form-actions">
              <button className="button button--primary" disabled={saving}><Save size={16} /> Lưu mô tả</button>
              <button type="button" className="button button--outline" onClick={() => { setEditing(null); setValues({ name: '', slug: '', description: '', isActive: true, isFixed: true }) }}>Hủy</button>
            </div>
          </form>
        )}

        <div className="commerce-toolbar">
          <span>Tổng cộng: <strong>{roots.length}</strong> danh mục chính · <strong>{groups.length}</strong> nhóm · <strong>{productTypes.length}</strong> loại sản phẩm</span>
          <input
            type="search"
            className="category-admin-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Lọc nhanh loại sản phẩm..."
            aria-label="Lọc nhanh loại sản phẩm"
          />
        </div>

        <div className="category-admin-tree">
          {filteredRoots.map((root) => (
            <section className="workspace-panel category-admin-branch" key={root.id}>
              <header className="category-admin-branch__head">
                <div>
                  <strong>{root.name}</strong>
                  <small>/{root.slug} · {root.groups.length} nhóm · {root.groups.reduce((sum, group) => sum + group.items.length, 0)} loại sản phẩm</small>
                </div>
                <div className="commerce-form-actions">
                  {root.is_fixed && <span className="commerce-pill">Cố định</span>}
                  <button className="button button--outline" type="button" onClick={() => edit(root)}>Sửa mô tả</button>
                </div>
              </header>
              <div className="category-admin-groups">
                {root.groups.map((group) => (
                  <div className="category-admin-group" key={group.id}>
                    <div className="category-admin-group__title">
                      <strong>{group.name}</strong>
                      <span>{group.items.length} loại</span>
                    </div>
                    <div className="category-admin-chips">
                      {group.items.map((leaf) => (
                        <span className="commerce-sku-chip" key={leaf.id} title={`/${leaf.slug}`}>
                          <strong>{leaf.name}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
          {!filteredRoots.length && <p className="workspace-notice">Không tìm thấy loại sản phẩm phù hợp với “{search}”.</p>}
        </div>
      </>}
    </section>
  )
}

const MOVEMENT_REASON_LABEL = {
  LEGACY_ALLOCATION: 'Phân bổ tồn kho cũ',
  RESTOCK_DIRECT: 'Nhập hàng trực tiếp',
  RESTOCK_APPROVED: 'Nhập hàng qua duyệt',
  CORRECTION: 'Điều chỉnh kiểm kê',
  ONLINE_ORDER: 'Trừ kho đơn Online',
  ONLINE_CANCELLATION: 'Hoàn kho hủy đơn Online',
  POS_SALE: 'Xuất bán tại quầy (POS)',
  POS_REVERSAL: 'Hoàn kho giao dịch quầy',
  RETURN: 'Khách trả hàng',
}

export function InventoryManager() {
  const auth = useAuth()
  const isOwner = auth.role === 'OWNER'
  const canUpdate = auth.hasPermission(PERMISSION.inventoryUpdate)
  const canDirectRestock = auth.hasPermission(PERMISSION.inventoryBranchRestock)
  const canReconcile = auth.hasPermission(PERMISSION.inventoryReconcile)

  const [branches, setBranches] = useState([])
  const [branchFilter, setBranchFilter] = useState(auth.branchId || '')
  const [data, setData] = useState({ stocks: [], movements: [], legacyUnallocated: [] })
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [selectedKey, setSelectedKey] = useState('')
  const [delta, setDelta] = useState('1')
  const [reason, setReason] = useState('RESTOCK_DIRECT')
  const [restockForm, setRestockForm] = useState({ branchId: auth.branchId || '', variantId: '', quantity: '10', supplierName: '', note: '' })
  const [reconcileForm, setReconcileForm] = useState({ branchId: '', variantId: '', quantity: '1', batchBranchId: '', batchPercent: '100' })
  const [status, setStatus] = useState(null)
  const [saving, setSaving] = useState(false)

  const refresh = async (overrideBranch = branchFilter) => {
    if (!auth.storeId) { setLoading(false); return }
    if (!isOwner && !auth.branchId) { setLoading(false); return }
    setLoading(true)
    try {
      const targetBranch = isOwner ? (overrideBranch || null) : auth.branchId
      const [branchRows, inventoryData] = await Promise.all([
        listStoreBranches(auth.storeId),
        listInventory(auth.storeId, targetBranch),
      ])
      const activeBranches = branchRows.filter((b) => b.is_active)
      setBranches(branchRows)
      setData(inventoryData)
      if (!restockForm.branchId && activeBranches.length) {
        setRestockForm((old) => ({ ...old, branchId: isOwner ? activeBranches[0].id : (auth.branchId || '') }))
      }
      if (!reconcileForm.branchId && activeBranches.length) {
        setReconcileForm((old) => ({
          ...old,
          branchId: activeBranches[0].id,
          batchBranchId: activeBranches[0].id,
        }))
      }
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void refresh() }, [auth.storeId, auth.branchId, branchFilter])

  const submitAdjustment = async (event) => {
    event.preventDefault()
    const amount = Number(delta)
    const [targetBranchId, targetVariantId] = selectedKey.split(':')
    if (!targetBranchId || !targetVariantId || !Number.isInteger(amount) || amount === 0) {
      setStatus({ type: 'error', message: 'Chọn chi nhánh/SKU và nhập số lượng nguyên khác 0.' })
      return
    }
    setSaving(true)
    setStatus(null)
    try {
      const quantity = await adjustInventory(targetVariantId, amount, reason, targetBranchId)
      setStatus({ type: 'success', message: `Đã cập nhật tồn kho chi nhánh: còn ${quantity} sản phẩm.` })
      await refresh()
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Không thể cập nhật tồn kho. Máy chủ từ chối hoặc tồn sẽ âm.' })
    } finally {
      setSaving(false)
    }
  }

  const submitDirectRestock = async (event) => {
    event.preventDefault()
    const qty = Number(restockForm.quantity)
    const targetBranch = isOwner ? restockForm.branchId : auth.branchId
    if (!targetBranch || !restockForm.variantId || !Number.isInteger(qty) || qty < 1) {
      setStatus({ type: 'error', message: 'Chọn chi nhánh, SKU và số lượng nhập nguyên dương.' })
      return
    }
    setSaving(true)
    setStatus(null)
    try {
      await directRestockBranchInventory(auth.storeId, {
        branchId: targetBranch,
        supplierName: restockForm.supplierName,
        note: restockForm.note,
        items: [{ variant_id: restockForm.variantId, quantity: qty }],
      })
      setRestockForm((old) => ({ ...old, supplierName: '', note: '', quantity: '10' }))
      setStatus({ type: 'success', message: 'Đã nhập hàng trực tiếp vào tồn kho chi nhánh và ghi nhận nhật ký.' })
      await refresh()
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Không thể nhập hàng trực tiếp.' })
    } finally {
      setSaving(false)
    }
  }

  const submitSingleReconcile = async (event) => {
    event.preventDefault()
    const qty = Number(reconcileForm.quantity)
    if (!reconcileForm.variantId || !reconcileForm.branchId || !Number.isInteger(qty) || qty < 1) {
      setStatus({ type: 'error', message: 'Chọn SKU tồn kho cũ, chi nhánh nhận và số lượng hợp lệ.' })
      return
    }
    setSaving(true)
    setStatus(null)
    try {
      const res = await allocateLegacyInventoryToBranch(reconcileForm.variantId, reconcileForm.branchId, qty)
      setStatus({
        type: 'success',
        message: `Đã phân bổ ${qty} sp sang chi nhánh. Tồn kho cũ chưa phân bổ còn: ${res.remaining_unallocated}.`,
      })
      await refresh()
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Không thể phân bổ tồn kho cũ.' })
    } finally {
      setSaving(false)
    }
  }

  const submitBatchReconcile = async () => {
    if (!reconcileForm.batchBranchId) return
    const pct = Number(reconcileForm.batchPercent)
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) return
    if (!window.confirm(`Phân bổ ${pct}% phần tồn kho cũ chưa gán vào chi nhánh đã chọn? Tổng tồn toàn cửa hàng được giữ nguyên không nhân đôi.`)) return
    setSaving(true)
    setStatus(null)
    try {
      const res = await allocateAllLegacyInventoryToBranch(reconcileForm.batchBranchId, pct)
      setStatus({
        type: 'success',
        message: `Đã phân bổ ${res.units_count} sản phẩm (${res.skus_count} SKU) từ tồn kho cũ vào chi nhánh.`,
      })
      await refresh()
    } catch (error) {
      setStatus({ type: 'error', message: error?.message || 'Không thể phân bổ hàng loạt.' })
    } finally {
      setSaving(false)
    }
  }

  const activeBranches = branches.filter((branch) => branch.is_active)
  const uniqueVariants = useMemo(() => {
    const seen = new Map()
    for (const row of data.stocks) {
      if (!seen.has(row.variant_id)) seen.set(row.variant_id, row)
    }
    return [...seen.values()]
  }, [data.stocks])
  const remainingLegacy = (data.legacyUnallocated || []).filter((item) => Number(item.unallocated_quantity) > 0)

  if (!isOwner && !auth.branchId) {
    return (
      <section className="workspace-page">
        <span className="workspace-kicker">Tồn kho chi nhánh</span>
        <h1>Chưa phân công chi nhánh</h1>
        <p className="workspace-notice">Tài khoản chưa được phân công chi nhánh nên chưa thể xem tồn kho.</p>
      </section>
    )
  }

  return (
    <section className="workspace-page">
      <span className="workspace-kicker">Vận hành kho chi nhánh</span>
      <h1>Tồn kho theo chi nhánh</h1>
      <p className="workspace-lead">
        {isOwner
          ? 'Theo dõi tồn kho từng chi nhánh, đối soát tồn kho cũ (không nhân đôi) và điều chỉnh / nhập hàng có nhật ký.'
          : 'Chỉ hiển thị tồn kho của chi nhánh bạn được phân công. Quản lý chi nhánh được nhập hàng trực tiếp; nhân viên bán hàng cần lập yêu cầu nhập hàng chờ duyệt.'}
      </p>

      {isOwner && (
        <div className="workspace-panel commerce-editor">
          <label className="field">
            <span className="field__label">Xem theo chi nhánh</span>
            <select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}>
              <option value="">Tất cả chi nhánh</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>{branch.name} ({branch.code}){!branch.is_active ? ' · Ngừng hoạt động' : ''}</option>
              ))}
            </select>
          </label>
        </div>
      )}

      {!canUpdate && (
        <p className="workspace-notice">
          Nhân viên bán hàng chỉ được xem tồn kho phục vụ bán hàng và không được tự cộng tồn kho trực tiếp. Để nhập hàng, hãy tạo phiếu tại mục <Link to="/management/approvals">Hàng chờ duyệt</Link>.
        </p>
      )}

      <Status value={status} />

      {loading ? <Loading /> : failed ? <DataError onRetry={() => void refresh()} /> : (
        <>
          {canDirectRestock && (
            <form className="workspace-panel commerce-editor" onSubmit={submitDirectRestock}>
              <h2><Plus size={18} /> Nhập hàng trực tiếp chi nhánh (có nhật ký)</h2>
              <div className="commerce-form-grid">
                <label className="field">
                  <span className="field__label">Chi nhánh nhận hàng</span>
                  <select
                    value={isOwner ? restockForm.branchId : (auth.branchId || '')}
                    disabled={!isOwner}
                    onChange={(event) => setRestockForm((old) => ({ ...old, branchId: event.target.value }))}
                    required
                  >
                    {activeBranches.map((branch) => (
                      <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field__label">SKU</span>
                  <select value={restockForm.variantId} onChange={(event) => setRestockForm((old) => ({ ...old, variantId: event.target.value }))} required>
                    <option value="">Chọn SKU...</option>
                    {uniqueVariants.map((item) => (
                      <option key={item.variant_id} value={item.variant_id}>{item.sku} · {item.product_name}</option>
                    ))}
                  </select>
                </label>
                <AuthField id="direct-restock-qty" label="Số lượng nhập" type="number" min="1" max="10000" step="1" value={restockForm.quantity} onChange={(event) => setRestockForm((old) => ({ ...old, quantity: event.target.value }))} required />
                <AuthField id="direct-restock-supplier" label="Nguồn nhập / NCC" value={restockForm.supplierName} onChange={(event) => setRestockForm((old) => ({ ...old, supplierName: event.target.value }))} maxLength={160} />
                <AuthField id="direct-restock-note" label="Ghi chú" value={restockForm.note} onChange={(event) => setRestockForm((old) => ({ ...old, note: event.target.value }))} maxLength={500} />
              </div>
              <button className="button button--primary" disabled={saving}><Save size={16} /> Nhập kho trực tiếp</button>
            </form>
          )}

          {canUpdate && (
            <form className="workspace-panel commerce-editor" onSubmit={submitAdjustment}>
              <h2><Warehouse size={18} /> Điều chỉnh kiểm kê tồn kho chi nhánh</h2>
              <div className="commerce-form-grid">
                <label className="field">
                  <span className="field__label">Chi nhánh · SKU</span>
                  <select value={selectedKey} onChange={(event) => setSelectedKey(event.target.value)} required>
                    <option value="">Chọn dòng tồn chi nhánh</option>
                    {data.stocks.map((item) => (
                      <option key={`${item.branch_id}:${item.variant_id}`} value={`${item.branch_id}:${item.variant_id}`}>
                        [{item.branch_name}] {item.sku} · {item.product_name} · Còn {item.quantity}
                      </option>
                    ))}
                  </select>
                </label>
                <AuthField id="inventory-delta" label="Số lượng thay đổi (+/-)" type="number" step="1" value={delta} onChange={(event) => setDelta(event.target.value)} required />
                <label className="field">
                  <span className="field__label">Lý do</span>
                  <select value={reason} onChange={(event) => setReason(event.target.value)}>
                    <option value="RESTOCK_DIRECT">Nhập kho bổ sung</option>
                    <option value="CORRECTION">Điều chỉnh kiểm kê</option>
                    <option value="RETURN">Hàng trả lại</option>
                  </select>
                </label>
              </div>
              <button className="button button--outline" disabled={saving}><Save size={16} /> Cập nhật kiểm kê</button>
            </form>
          )}

          {canReconcile && (
            <section className="workspace-panel commerce-editor">
              <h2>Đối soát & Phân bổ tồn kho cũ sang chi nhánh (OWNER)</h2>
              <p className="workspace-lead">
                Tồn kho cũ phạm vi cửa hàng được giữ riêng tại quỹ chưa phân bổ để không nhân đôi số lượng. Còn <strong>{remainingLegacy.length}</strong> SKU có tồn chưa phân bổ ({remainingLegacy.reduce((s, r) => s + Number(r.unallocated_quantity), 0)} sp).
              </p>
              {remainingLegacy.length > 0 && (
                <>
                  <form className="commerce-form-grid" onSubmit={submitSingleReconcile}>
                    <label className="field">
                      <span className="field__label">SKU tồn chưa phân bổ</span>
                      <select value={reconcileForm.variantId} onChange={(event) => setReconcileForm((old) => ({ ...old, variantId: event.target.value }))} required>
                        <option value="">Chọn SKU...</option>
                        {remainingLegacy.map((item) => (
                          <option key={item.variant_id} value={item.variant_id}>
                            {item.sku} · {item.product_name} (Chưa phân bổ: {item.unallocated_quantity} / Gốc: {item.initial_quantity})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span className="field__label">Chi nhánh nhận</span>
                      <select value={reconcileForm.branchId} onChange={(event) => setReconcileForm((old) => ({ ...old, branchId: event.target.value }))} required>
                        {activeBranches.map((branch) => (
                          <option key={branch.id} value={branch.id}>{branch.name}</option>
                        ))}
                      </select>
                    </label>
                    <AuthField id="reconcile-qty" label="Số lượng chuyển sang chi nhánh" type="number" min="1" step="1" value={reconcileForm.quantity} onChange={(event) => setReconcileForm((old) => ({ ...old, quantity: event.target.value }))} required />
                    <div className="commerce-form-actions">
                      <button type="submit" className="button button--primary" disabled={saving}>Phân bổ SKU</button>
                    </div>
                  </form>
                  <div className="commerce-form-actions">
                    <select value={reconcileForm.batchBranchId} onChange={(event) => setReconcileForm((old) => ({ ...old, batchBranchId: event.target.value }))}>
                      {activeBranches.map((branch) => (
                        <option key={branch.id} value={branch.id}>{branch.name}</option>
                      ))}
                    </select>
                    <select value={reconcileForm.batchPercent} onChange={(event) => setReconcileForm((old) => ({ ...old, batchPercent: event.target.value }))}>
                      <option value="50">Chuyển 50% phần còn lại</option>
                      <option value="100">Chuyển 100% phần còn lại</option>
                    </select>
                    <button type="button" className="button button--outline" disabled={saving} onClick={() => void submitBatchReconcile()}>
                      Phân bổ hàng loạt từ tồn cũ
                    </button>
                  </div>
                </>
              )}
              {data.legacyUnallocated.length > 0 && (
                <div className="commerce-table-wrap">
                  <table className="commerce-table">
                    <thead>
                      <tr><th>SKU</th><th>Sản phẩm</th><th>Số gốc trước tách</th><th>Đã phân bổ</th><th>Còn chưa phân bổ</th><th>Tổng tại các chi nhánh</th></tr>
                    </thead>
                    <tbody>
                      {data.legacyUnallocated.slice(0, 20).map((item) => (
                        <tr key={item.variant_id}>
                          <td>{item.sku}</td>
                          <td>{item.product_name}</td>
                          <td>{item.initial_quantity}</td>
                          <td>{item.allocated_quantity}</td>
                          <td><strong>{item.unallocated_quantity}</strong></td>
                          <td>{item.branch_total_quantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          <section className="workspace-section">
            <h2>Tồn kho hiện tại tại chi nhánh ({data.stocks.length})</h2>
            {data.stocks.length ? (
              <div className="commerce-table-wrap">
                <table className="commerce-table">
                  <thead><tr><th>Chi nhánh</th><th>Sản phẩm</th><th>SKU</th><th>Tồn hiện tại</th><th>Cập nhật</th></tr></thead>
                  <tbody>
                    {data.stocks.map((item) => (
                      <tr key={`${item.branch_id}:${item.variant_id}`}>
                        <td>{item.branch_name} ({item.branch_code})</td>
                        <td>{item.product_name}</td>
                        <td>{item.sku}</td>
                        <td><strong>{item.quantity}</strong></td>
                        <td>{new Date(item.updated_at).toLocaleString('vi-VN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="workspace-notice">Chưa có dữ liệu tồn kho cho phạm vi đã chọn.</p>}
          </section>

          <section className="workspace-section">
            <h2>Lịch sử biến động tồn kho chi nhánh ({data.movements.length})</h2>
            {data.movements.length ? (
              <div className="commerce-table-wrap">
                <table className="commerce-table">
                  <thead><tr><th>Thời gian</th><th>Chi nhánh</th><th>SKU</th><th>Biến động</th><th>Lý do</th><th>Người thực hiện</th></tr></thead>
                  <tbody>
                    {data.movements.map((item) => (
                      <tr key={item.id}>
                        <td>{new Date(item.created_at).toLocaleString('vi-VN')}</td>
                        <td>{item.branch_name}</td>
                        <td>{item.sku}</td>
                        <td><strong>{item.delta > 0 ? `+${item.delta}` : item.delta}</strong></td>
                        <td>{MOVEMENT_REASON_LABEL[item.reason] || item.reason}</td>
                        <td>{item.actor_name || item.actor_id?.slice(0, 8) || 'Hệ thống'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="workspace-notice">Chưa có biến động tồn kho chi nhánh.</p>}
          </section>
        </>
      )}
    </section>
  )
}

const NEXT_ORDER_STATUS = { PENDING: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['PROCESSING', 'CANCELLED'], PROCESSING: ['SHIPPED', 'CANCELLED'], SHIPPED: ['DELIVERED'] }
const STATUS_LABEL = { PENDING: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', PROCESSING: 'Đang xử lý', SHIPPED: 'Đang giao', DELIVERED: 'Đã giao', CANCELLED: 'Đã hủy', REFUNDED: 'Đã hoàn tiền' }

export function OrdersPage({ customerView = false }) {
  const auth = useAuth()
  const canConfirmCodPayment = auth.hasPermission(PERMISSION.posTransactionApprove)
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [status, setStatus] = useState(null)
  const refresh = async () => {
    setLoading(true)
    try { setOrders(await listOrders(customerView ? auth.user?.id : null)); setFailed(false) }
    catch { setFailed(true) }
    finally { setLoading(false) }
  }
  useEffect(() => { if (auth.status === 'authenticated') void refresh(); else setLoading(false) }, [auth.status, auth.user?.id, customerView])
  const updateStatus = async (order, nextStatus) => {
    setBusyId(order.id); setStatus(null)
    try { await setOrderStatus(order.id, nextStatus); setStatus({ type: 'success', message: `Đơn hàng đã chuyển sang: ${STATUS_LABEL[nextStatus]}.` }); await refresh() }
    catch { setStatus({ type: 'error', message: 'Không thể đổi trạng thái đơn hàng. Máy chủ kiểm tra quyền theo chi nhánh và luồng chuyển trạng thái.' }) }
    finally { setBusyId('') }
  }
  const confirmCodPaid = async (order) => {
    setBusyId(order.id); setStatus(null)
    try { await recordCodOrderPayment(order.id, 'Xác nhận đã thu tiền COD sau giao hàng'); setStatus({ type: 'success', message: `Đã ghi nhận thu tiền COD cho đơn #${order.id.slice(0, 8)}.` }); await refresh() }
    catch { setStatus({ type: 'error', message: 'Không thể ghi nhận thu tiền COD.' }) }
    finally { setBusyId('') }
  }
  return <section className="workspace-page"><span className="workspace-kicker">{customerView ? 'Tài khoản' : 'Đơn hàng online'}</span><h1>{customerView ? 'Đơn hàng của tôi' : 'Đơn hàng online'}</h1><p className="workspace-lead">{customerView ? 'Chỉ hiển thị đơn hàng thuộc tài khoản này.' : 'Đơn hàng được lọc nghiêm ngặt theo chi nhánh ở Supabase RLS. Đơn lịch sử trước phân chi nhánh chỉ hiển thị với OWNER.'}</p><Status value={status} />{loading ? <Loading /> : failed ? <DataError onRetry={refresh} /> : orders.length ? <div className="commerce-record-list">{orders.map((order) => <article className="commerce-order" key={order.id}><header><div><strong>Đơn #{order.id.slice(0, 8)} · {order.branch?.name ? `Chi nhánh ${order.branch.name}` : 'Đơn lịch sử trước phân chi nhánh'}</strong><span>{new Date(order.created_at).toLocaleString('vi-VN')} · {STATUS_LABEL[order.status] || order.status}</span></div><strong>{formatPrice(Number(order.total))}</strong></header><div className="commerce-order__items">{order.items.map((item) => <div className="commerce-order-item" key={item.id}><p><span>{item.product_name} · {item.sku} × {item.quantity}</span><strong>{formatPrice(Number(item.unit_price) * item.quantity)}</strong></p>{customerView && order.status === 'DELIVERED' && (item.alreadyReviewed ? <span className="commerce-review-done">Bạn đã gửi đánh giá sản phẩm này.</span> : <ReviewForm item={item} userId={auth.user.id} onSaved={refresh} />)}</div>)}</div><p className="commerce-order__shipping">Giao tới: {order.shipping_address?.recipient_name}, {order.shipping_address?.phone} · {order.shipping_address?.address_line}, {order.shipping_address?.ward}, {order.shipping_address?.district}, {order.shipping_address?.province}</p>{!customerView && <div className="commerce-order__actions"><span>Khách: {order.customer_id.slice(0, 8)} · {order.payment_method} / {order.payment_status}</span>{canConfirmCodPayment && order.payment_method === 'COD' && order.status === 'DELIVERED' && order.payment_status !== 'PAID' && <button type="button" className="button button--outline" disabled={busyId === order.id} onClick={() => void confirmCodPaid(order)}><CheckCircle2 size={14} /> Ghi nhận đã thu COD</button>}<select aria-label="Trạng thái mới" value="" disabled={busyId === order.id || !(NEXT_ORDER_STATUS[order.status] || []).length} onChange={(event) => event.target.value && void updateStatus(order, event.target.value)}><option value="">Cập nhật trạng thái</option>{(NEXT_ORDER_STATUS[order.status] || []).map((next) => <option value={next} key={next}>{STATUS_LABEL[next]}</option>)}</select>{busyId === order.id && <LoaderCircle size={16} className="spin" />}</div>}</article>)}</div> : <div className="workspace-panel commerce-empty"><PackageCheck size={24} /><p>{customerView ? 'Bạn chưa có đơn hàng.' : 'Chưa có đơn hàng trong phạm vi quản lý.'}</p></div>}</section>
}

function ReviewForm({ item, userId, onSaved }) {
  const [rating, setRating] = useState('5')
  const [content, setContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState(null)
  const submit = async (event) => {
    event.preventDefault()
    setSaving(true); setStatus(null)
    try { await createProductReview(userId, item, rating, content); setStatus({ type: 'success', message: 'Đã gửi đánh giá để cửa hàng duyệt.' }); await onSaved() }
    catch { setStatus({ type: 'error', message: 'Không gửi được đánh giá. Mỗi khách hàng chỉ đánh giá sản phẩm một lần.' }) }
    finally { setSaving(false) }
  }
  return <details className="commerce-review"><summary><Star size={14} aria-hidden="true" /> Viết đánh giá</summary><form onSubmit={submit}><label className="field"><span className="field__label">Số sao</span><select value={rating} onChange={(event) => setRating(event.target.value)}>{[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} sao</option>)}</select></label><label className="field"><span className="field__label">Nhận xét (tùy chọn)</span><textarea rows={2} maxLength={2000} value={content} onChange={(event) => setContent(event.target.value)} /></label><Status value={status} /><button className="button button--outline" disabled={saving}>{saving ? 'Đang gửi...' : 'Gửi đánh giá'}</button></form></details>
}

const emptyAddress = { recipientName: '', phone: '', addressLine: '', ward: '', district: '', province: '', isDefault: false }

export function AddressBookPage() {
  const auth = useAuth()
  const [addresses, setAddresses] = useState([])
  const [values, setValues] = useState(emptyAddress)
  const [editing, setEditing] = useState(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [status, setStatus] = useState(null)
  const [saving, setSaving] = useState(false)
  const refresh = async () => {
    setLoading(true)
    try { setAddresses(await listAddresses(auth.user.id)); setFailed(false) }
    catch { setFailed(true) }
    finally { setLoading(false) }
  }
  useEffect(() => { if (auth.user?.id) void refresh(); else setLoading(false) }, [auth.user?.id])
  const submit = async (event) => {
    event.preventDefault()
    if (!isValidPhone(values.phone)) { setStatus({ type: 'error', message: 'Nhập số điện thoại hợp lệ tại Việt Nam.' }); return }
    setSaving(true); setStatus(null)
    try { await saveAddress(auth.user.id, values, editing); setStatus({ type: 'success', message: 'Đã lưu địa chỉ.' }); setValues(emptyAddress); setEditing(null); await refresh() }
    catch { setStatus({ type: 'error', message: 'Không thể lưu địa chỉ. Kiểm tra thông tin và thử lại.' }) }
    finally { setSaving(false) }
  }
  const edit = (address) => { setEditing(address.id); setValues({ recipientName: address.recipient_name, phone: address.phone, addressLine: address.address_line, ward: address.ward, district: address.district, province: address.province, isDefault: address.is_default }); setStatus(null) }
  const makeDefault = async (id) => { setStatus(null); try { await setDefaultAddress(id); await refresh(); setStatus({ type: 'success', message: 'Đã đặt địa chỉ mặc định.' }) } catch { setStatus({ type: 'error', message: 'Không thể đặt địa chỉ mặc định.' }) } }
  const deleteAddress = async (address) => {
    if (!window.confirm(`Xóa địa chỉ giao hàng của ${address.recipient_name}?`)) return
    setStatus(null); try { await removeAddress(auth.user.id, address.id); await refresh(); setStatus({ type: 'success', message: 'Đã xóa địa chỉ.' }) } catch { setStatus({ type: 'error', message: 'Không thể xóa địa chỉ.' }) }
  }
  return <section className="workspace-page"><span className="workspace-kicker">Tài khoản</span><h1>Địa chỉ giao hàng</h1><p className="workspace-lead">Địa chỉ chỉ tài khoản này được phép xem và chỉnh sửa.</p><form className="workspace-panel commerce-editor" onSubmit={submit}><h2>{editing ? 'Cập nhật địa chỉ' : 'Thêm địa chỉ'}</h2><div className="commerce-form-grid"><AuthField id="address-recipient" label="Người nhận" value={values.recipientName} onChange={(event) => setValues((old) => ({ ...old, recipientName: event.target.value }))} autoComplete="name" required maxLength={120} /><AuthField id="address-phone" label="Số điện thoại" type="tel" value={values.phone} onChange={(event) => setValues((old) => ({ ...old, phone: event.target.value }))} autoComplete="tel" required /><AuthField id="address-line" label="Địa chỉ cụ thể" value={values.addressLine} onChange={(event) => setValues((old) => ({ ...old, addressLine: event.target.value }))} autoComplete="street-address" required maxLength={300} /><AuthField id="address-ward" label="Phường / xã" value={values.ward} onChange={(event) => setValues((old) => ({ ...old, ward: event.target.value }))} /><AuthField id="address-district" label="Quận / huyện" value={values.district} onChange={(event) => setValues((old) => ({ ...old, district: event.target.value }))} /><AuthField id="address-province" label="Tỉnh / thành phố" value={values.province} onChange={(event) => setValues((old) => ({ ...old, province: event.target.value }))} required maxLength={120} /><label className="commerce-checkbox"><input type="checkbox" checked={values.isDefault} onChange={(event) => setValues((old) => ({ ...old, isDefault: event.target.checked }))} /> Đặt làm địa chỉ mặc định</label></div><Status value={status} /><div className="commerce-form-actions"><button className="button button--primary" disabled={saving}><Save size={16} /> Lưu địa chỉ</button>{editing && <button className="button button--outline" type="button" onClick={() => { setEditing(null); setValues(emptyAddress) }}>Hủy</button>}</div></form>{loading ? <Loading /> : failed ? <DataError onRetry={refresh} /> : <div className="commerce-record-list">{addresses.map((address) => <article className="commerce-record" key={address.id}><div className="commerce-record__main"><strong>{address.recipient_name} {address.is_default && <span className="commerce-pill">Mặc định</span>}</strong><span>{address.phone} · {address.address_line}, {address.ward}, {address.district}, {address.province}</span></div><div className="commerce-form-actions"><button className="button button--outline" type="button" onClick={() => edit(address)}>Sửa</button>{!address.is_default && <button className="button button--outline" type="button" onClick={() => void makeDefault(address.id)}>Đặt mặc định</button>}<button className="commerce-icon-button" type="button" aria-label="Xóa địa chỉ" onClick={() => void deleteAddress(address)}><Trash2 size={16} /></button></div></article>)}{!addresses.length && <p className="workspace-notice">Chưa lưu địa chỉ giao hàng.</p>}</div>}</section>
}

export function CheckoutPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [cart, setCart] = useState(null)
  const [branches, setBranches] = useState([])
  const [branchId, setBranchId] = useState('')
  const [addresses, setAddresses] = useState([])
  const [addressId, setAddressId] = useState('')
  const [note, setNote] = useState('')
  const [promotionCode, setPromotionCode] = useState('')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState(null)
  const amount = useMemo(() => (cart?.items || []).reduce((sum, item) => sum + item.price * item.quantity, 0), [cart])
  const refresh = async () => {
    setLoading(true)
    try {
      const active = await findActiveCartForCustomer(auth.user.id)
      const [loadedCart, loadedAddresses, loadedBranches] = await Promise.all([
        active ? loadCart(active.store_id, auth.user.id) : Promise.resolve({ cartId: null, items: [] }),
        listAddresses(auth.user.id),
        active?.store_id ? listPublicBranches(active.store_id) : Promise.resolve([]),
      ])
      setCart(loadedCart); setAddresses(loadedAddresses); setBranches(loadedBranches)
      setAddressId(loadedAddresses.find((row) => row.is_default)?.id || loadedAddresses[0]?.id || '')
      setFailed(false)
    } catch { setFailed(true) }
    finally { setLoading(false) }
  }
  useEffect(() => { if (auth.user?.id) void refresh(); else setLoading(false) }, [auth.user?.id])
  const submit = async (event) => {
    event.preventDefault()
    if (!cart?.cartId || !addressId) return
    setSaving(true); setStatus(null)
    try {
      const orderId = await checkoutCart(cart.cartId, addressId, note, promotionCode, branchId || null)
      navigate('/account/orders', { replace: true, state: { orderPlaced: orderId } })
    } catch { setStatus({ type: 'error', message: 'Không thể tạo đơn. Kiểm tra tồn kho chi nhánh, địa chỉ, giỏ hàng và mã khuyến mãi.' }) }
    finally { setSaving(false) }
  }
  return <section className="workspace-page workspace-page--narrow"><span className="workspace-kicker">Thanh toán</span><h1>Xác nhận đơn hàng</h1><p className="workspace-lead">Máy chủ tự gán chi nhánh xử lý (hoặc theo chi nhánh bạn chọn), khóa và trừ đúng tồn kho chi nhánh khi tạo đơn COD.</p>{loading ? <Loading /> : failed ? <DataError onRetry={refresh} /> : !cart?.items.length ? <div className="workspace-panel commerce-empty"><PackageCheck /><p>Giỏ hàng hiện không có sản phẩm.</p><button className="button button--outline" onClick={() => navigate('/')}>Tiếp tục mua sắm <ArrowRight size={15} /></button></div> : <form className="workspace-panel commerce-editor" onSubmit={submit}><h2>Sản phẩm trong đơn</h2>{cart.items.map((item) => <div className="checkout-line" key={item.id}><span>{item.name} · {item.sku} × {item.quantity}</span><strong>{formatPrice(item.price * item.quantity)}</strong></div>)}<div className="checkout-line checkout-line--total"><strong>Tổng tạm tính</strong><strong>{formatPrice(amount)}</strong></div>{branches.length > 0 && <label className="field"><span className="field__label">Chi nhánh xử lý & giao hàng</span><select value={branchId} onChange={(event) => setBranchId(event.target.value)}><option value="">Tự động chọn chi nhánh còn hàng (Ưu tiên chi nhánh mặc định)</option>{branches.map((branch) => <option value={branch.id} key={branch.id}>{branch.name} ({branch.code})</option>)}</select></label>}<label className="field"><span className="field__label">Địa chỉ giao hàng</span><select value={addressId} onChange={(event) => setAddressId(event.target.value)} required><option value="">Chọn địa chỉ</option>{addresses.map((address) => <option value={address.id} key={address.id}>{address.recipient_name} · {address.phone} · {address.address_line}, {address.province}</option>)}</select></label>{!addresses.length && <p className="workspace-form__hint">Bạn cần thêm địa chỉ trước khi đặt hàng.</p>}<label className="field"><span className="field__label">Mã khuyến mãi (tùy chọn)</span><input autoCapitalize="characters" maxLength={40} value={promotionCode} onChange={(event) => setPromotionCode(event.target.value.toUpperCase())} placeholder="Nhập mã của cửa hàng" /></label><p className="workspace-form__hint">Mã được xác minh và tính giảm giá tại database khi đặt đơn.</p><label className="field"><span className="field__label">Ghi chú đơn hàng (tùy chọn)</span><textarea rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} /></label><Status value={status} /><button className="button button--primary" type="submit" disabled={saving || !addresses.length}>{saving ? <LoaderCircle size={16} className="spin" /> : <PackageCheck size={16} />} Đặt hàng · COD</button></form>}</section>
}
