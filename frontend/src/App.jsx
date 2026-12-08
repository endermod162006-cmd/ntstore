import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useOutletContext } from 'react-router'
import {
  ArrowLeft,
  ArrowRight,
  Baby,
  ChevronLeft,
  ChevronRight,
  Flower2,
  Heart,
  Mail,
  MapPin,
  Menu,
  Search,
  Shirt,
  ShoppingBag,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import AuthPage from './components/AuthPage'
import { BrandLogoWordmark } from './components/BrandMark'
import { categories, formatPrice, formatSold, productsByCategory } from './data/products'
import { AuthLoadingState, ProtectedRoute } from './auth/ProtectedRoute'
import { PERMISSION, hasPermission, safeInternalPath } from './auth/permissions'
import { useAuth } from './auth/AuthProvider'
import AccountLayout from './layouts/AccountLayout'
import ManagementLayout from './layouts/ManagementLayout'
import { AccountDashboard } from './pages/WorkspacePages'
import ChatPage from './pages/ChatPage'
import WorkspacePage from './pages/WorkspacePages'
import { isSupabaseConfigured } from './services/supabaseClient'
import { emptyProductsByCategory, loadFavoriteIds, loadStorefrontCatalog, setFavorite as saveFavorite } from './services/storefrontService'
import { addCartItem, changeCartItem, loadCart, mergeGuestCartIntoCustomer } from './services/cartService'

const heroSlides = [
  {
    eyebrow: 'Bộ sưu tập nổi bật',
    title: 'Phong cách thời thượng cho mọi khoảnh khắc',
    description: 'Tự tin thể hiện cá tính với những bộ trang phục đẹp và dễ phối từ T-clothes.',
    image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1500&q=88',
    alt: 'Người mẫu trong trang phục thời trang hiện đại',
    category: 'women',
    tone: 'mint',
    primary: 'Mua sắm ngay',
    secondary: 'Khám phá thêm',
  },
  {
    eyebrow: 'Mặc đẹp theo cách của bạn',
    title: 'Phong cách nam hiện đại, thoải mái mỗi ngày',
    description: 'Những thiết kế gọn gàng, dễ phối để bạn luôn tự tin trong mọi lịch trình.',
    image: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=1500&q=88',
    alt: 'Người mẫu nam trong trang phục thường ngày',
    category: 'men',
    tone: 'sage',
    primary: 'Xem thời trang nam',
    secondary: 'Gợi ý cho bạn',
  },
  {
    eyebrow: 'Cùng bé khám phá',
    title: 'Thoải mái vận động, vui trọn ngày dài',
    description: 'Trang phục mềm mại, năng động cho những cuộc phiêu lưu nhỏ của bé.',
    image: 'https://images.unsplash.com/photo-1742541755766-f8495b15bc98?auto=format&fit=crop&w=1500&q=88',
    alt: 'Trang phục trẻ em sáng màu trong bối cảnh ngoài trời',
    category: 'kids',
    tone: 'pink',
    primary: 'Khám phá thời trang bé',
    secondary: 'Xem đồ sơ sinh',
  },
  {
    eyebrow: 'Dịu dàng từ những ngày đầu',
    title: 'Mềm mại nâng niu bé yêu',
    description: 'Chất liệu êm dịu và những thiết kế đáng yêu cho hành trình đầu đời.',
    image: 'https://images.unsplash.com/photo-1622290319146-7b63df48a635?auto=format&fit=crop&w=1500&q=88',
    alt: 'Bộ quần áo sơ sinh tông màu dịu nhẹ',
    category: 'baby',
    tone: 'cream',
    primary: 'Khám phá đồ sơ sinh',
    secondary: 'Xem thời trang trẻ em',
  },
]

const categoryIcon = {
  women: Flower2,
  men: Shirt,
  kids: Sparkles,
  baby: Baby,
}

function Logo({ onClick }) {
  return (
    <a className="brand" href="/" aria-label="T-clothes – Về trang chủ" onClick={onClick}>
      <BrandLogoWordmark className="brand__wordmark" />
    </a>
  )
}

function SocialGlyph({ type }) {
  if (type === 'facebook') return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.4 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.5 1.6-1.5h1.7V3.1c-.3 0-1.4-.1-2.6-.1-2.6 0-4.3 1.6-4.3 4.5v2.1H7v3.2h2.8V21h3.6Z" /></svg>
  if (type === 'instagram') return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.3" y="3.3" width="17.4" height="17.4" rx="5" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="17.7" cy="6.6" r="1.1" fill="currentColor" /></svg>
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.7 8.2a6.7 6.7 0 0 1-4-1.3v8.2a5.7 5.7 0 1 1-5.1-5.7v3.1a2.7 2.7 0 1 0 2.1 2.6V2.8h3.1a6.7 6.7 0 0 0 3.9 4v1.4Z" /></svg>
}

function SafeImage({ src, alt, className = '', loading = 'lazy', fetchPriority }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  if (failed) {
    return <div className={`image-fallback ${className}`} role="img" aria-label={`${alt} — ảnh minh họa chưa tải được`}><Shirt size={30} aria-hidden="true" /><span>Ảnh minh họa</span></div>
  }
  return <img className={className} src={src} alt={alt} loading={loading} fetchPriority={fetchPriority} onError={() => setFailed(true)} />
}

function SearchBar({ value, onChange, onSubmit, compact = false }) {
  return (
    <form className={`searchbar ${compact ? 'searchbar--compact' : ''}`} role="search" onSubmit={onSubmit}>
      <label className="sr-only" htmlFor={compact ? 'mobile-search' : 'desktop-search'}>Tìm kiếm sản phẩm</label>
      <Search size={18} aria-hidden="true" />
      <input
        id={compact ? 'mobile-search' : 'desktop-search'}
        type="search"
        name="q"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Tìm kiếm sản phẩm..."
        autoComplete="off"
      />
      <button type="submit" aria-label="Tìm kiếm"><Search size={18} aria-hidden="true" /></button>
    </form>
  )
}

function Header({ query, setQuery, onSearch, favoriteCount, cartCount, onDialog, onCategoryNavigate, onNavigateAuth, onAccountNavigate, onHome, canFavorite, canCart, accountLabel }) {
  return (
    <header className="site-header">
      <div className="header-main page-container">
        <Logo onClick={onHome} />
        <nav className="primary-nav" aria-label="Danh mục sản phẩm">
          {categories.map((category) => (
            <a key={category.id} href={`#${category.id}`} onClick={(event) => onCategoryNavigate(event, category.id)}>
              {category.title}<ChevronRight size={14} className="nav-chevron" aria-hidden="true" />
            </a>
          ))}
        </nav>
        <div className="header-search"><SearchBar value={query} onChange={setQuery} onSubmit={onSearch} /></div>
        <div className="header-actions">
          <button className="icon-action" type="button" aria-label={accountLabel} title={accountLabel} onClick={onAccountNavigate}>
            <UserRound aria-hidden="true" /><span>{accountLabel}</span>
          </button>
          {canFavorite && <button className="icon-action icon-action--count" type="button" aria-label={`Yêu thích, ${favoriteCount} sản phẩm`} title="Yêu thích" onClick={() => onDialog({ type: 'favorites' })}>
            <span className="icon-wrap"><Heart aria-hidden="true" />{favoriteCount > 0 && <b>{favoriteCount}</b>}</span><span>Yêu thích</span>
          </button>}
          {canCart && <button className="icon-action icon-action--count" type="button" aria-label={`Giỏ hàng, ${cartCount} sản phẩm`} title="Giỏ hàng" onClick={() => onDialog({ type: 'cart' })}>
            <span className="icon-wrap"><ShoppingBag aria-hidden="true" />{cartCount > 0 && <b>{cartCount}</b>}</span><span>Giỏ hàng</span>
          </button>}
          <button className="icon-action menu-action" type="button" aria-label="Mở menu" title="Menu" onClick={() => onDialog({ type: 'menu' })}>
            <Menu aria-hidden="true" /><span>Menu</span>
          </button>
        </div>
        <button className="mobile-menu-button" type="button" aria-label="Mở menu" onClick={() => onDialog({ type: 'menu' })}><Menu aria-hidden="true" /></button>
      </div>
      <div className="header-search-mobile page-container"><SearchBar compact value={query} onChange={setQuery} onSubmit={onSearch} /></div>
    </header>
  )
}

function HeroSlider({ onCategoryNavigate, isDemo, banners = [] }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const touchStart = useRef(null)
  if (banners.length) return <ManagedBannerSlider banners={banners} />
  const current = heroSlides[activeIndex]
  const move = (direction) => setActiveIndex((index) => (index + direction + heroSlides.length) % heroSlides.length)
  const secondaryCategory = current.category === 'kids' ? 'baby' : current.category === 'baby' ? 'kids' : current.category
  const secondaryLabel = current.category === 'kids' ? 'Đồ sơ sinh' : current.category === 'baby' ? 'Thời trang trẻ em' : 'Gợi ý cho bạn'

  return (
    <section
      className={`hero hero--${current.tone}`}
      aria-roledescription="carousel"
      aria-label="Bộ sưu tập nổi bật"
      onTouchStart={(event) => { touchStart.current = event.changedTouches[0].clientX }}
      onTouchEnd={(event) => {
        if (touchStart.current === null) return
        const delta = event.changedTouches[0].clientX - touchStart.current
        if (Math.abs(delta) > 48) move(delta < 0 ? 1 : -1)
        touchStart.current = null
      }}
    >
      <div className="hero__inner page-container">
        <div className="hero__copy" key={current.title}>
          <p className="eyebrow"><span className="eyebrow__dot" />{current.eyebrow}</p>
          <h1>{current.title}</h1>
          <p className="hero__description">{current.description}</p>
          <div className="hero__actions">
            <a className="button button--primary" href={`#${current.category}`} onClick={(event) => onCategoryNavigate(event, current.category)}>{current.primary}<ArrowRight size={18} aria-hidden="true" /></a>
            <a className="button button--outline" href={`#${secondaryCategory}`} onClick={(event) => onCategoryNavigate(event, secondaryCategory)}>{current.secondary}</a>
          </div>
          {isDemo && <p className="hero__demo-note">Bộ sưu tập và sản phẩm đang hiển thị là dữ liệu minh họa.</p>}
        </div>
        <div className="hero__art" aria-hidden="true">
          <div className="hero__halo" />
          <SafeImage key={current.category} className="hero__image" src={current.image} alt={current.alt} loading="eager" fetchPriority="high" />
          <div className="hero__floating hero__floating--top"><Sparkles size={16} /><span>Phong cách<br /><strong>mỗi ngày</strong></span></div>
          <div className="hero__floating hero__floating--bottom"><span className="hero__floating-dot" /><span>Chọn đồ dễ phối<br /><strong>cho cả nhà</strong></span></div>
        </div>
      </div>
      <button className="hero-arrow hero-arrow--left" type="button" aria-label="Slide trước" onClick={() => move(-1)}><ArrowLeft aria-hidden="true" /></button>
      <button className="hero-arrow hero-arrow--right" type="button" aria-label="Slide tiếp theo" onClick={() => move(1)}><ArrowRight aria-hidden="true" /></button>
      <div className="hero-dots" role="group" aria-label="Chọn slide">
        {heroSlides.map((slide, index) => <button key={slide.category} type="button" className={index === activeIndex ? 'is-active' : ''} aria-label={`Slide ${index + 1}: ${slide.eyebrow}`} aria-pressed={index === activeIndex} onClick={() => setActiveIndex(index)} />)}
      </div>
      <span className="sr-only" aria-live="polite">Slide {activeIndex + 1} trên {heroSlides.length}: {current.title}</span>
    </section>
  )
}

function ManagedBannerSlider({ banners }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const touchStart = useRef(null)
  const current = banners[activeIndex % banners.length]
  const move = (direction) => setActiveIndex((index) => (index + direction + banners.length) % banners.length)
  return <section className="hero hero--managed" aria-roledescription="carousel" aria-label="Banner cửa hàng" onTouchStart={(event) => { touchStart.current = event.changedTouches[0].clientX }} onTouchEnd={(event) => { if (touchStart.current === null) return; const delta = event.changedTouches[0].clientX - touchStart.current; if (Math.abs(delta) > 48) move(delta < 0 ? 1 : -1); touchStart.current = null }}>
    <div className="hero__inner page-container"><div className="hero__copy" key={current.id}><p className="eyebrow"><span className="eyebrow__dot" />BỘ SƯU TẬP NỔI BẬT</p><h1>{current.title}</h1><p className="hero__description">Khám phá lựa chọn thời trang mới từ T-clothes.</p><div className="hero__actions"><a className="button button--primary" href={current.target_url || '#women'}>Khám phá ngay <ArrowRight size={18} aria-hidden="true" /></a></div></div><div className="hero__art"><SafeImage className="hero__image" src={current.image_url} alt={current.image_alt || current.title} loading="eager" fetchPriority="high" /></div></div>
    {banners.length > 1 && <><button className="hero-arrow hero-arrow--left" type="button" aria-label="Banner trước" onClick={() => move(-1)}><ArrowLeft aria-hidden="true" /></button><button className="hero-arrow hero-arrow--right" type="button" aria-label="Banner tiếp theo" onClick={() => move(1)}><ArrowRight aria-hidden="true" /></button><div className="hero-dots" role="group" aria-label="Chọn banner">{banners.map((banner, index) => <button key={banner.id} type="button" className={index === activeIndex ? 'is-active' : ''} aria-label={`Banner ${index + 1}: ${banner.title}`} aria-pressed={index === activeIndex} onClick={() => setActiveIndex(index)} />)}</div></>}
    <span className="sr-only" aria-live="polite">Banner {activeIndex + 1} trên {banners.length}: {current.title}</span>
  </section>
}

function ProductCard({ product, isFavorite, onFavorite, onPreview, canFavorite }) {
  const discount = product.originalPrice && product.originalPrice > product.price
    ? Math.round((1 - product.price / product.originalPrice) * 100)
    : null
  return (
    <article className="product-card">
      <div className="product-card__visual">
        <button className="product-card__image-button" type="button" onClick={() => onPreview(product)} aria-label={`Xem thông tin mẫu: ${product.name}`}>
          <SafeImage className="product-card__image" src={product.image} alt={product.imageAlt || product.name} />
        </button>
        {canFavorite && <button
          className={`favorite-toggle ${isFavorite ? 'is-selected' : ''}`}
          type="button"
          aria-label={`${isFavorite ? 'Bỏ' : 'Thêm'} ${product.name} ${isFavorite ? 'khỏi' : 'vào'} danh sách yêu thích`}
          aria-pressed={isFavorite}
          onClick={() => onFavorite(product.id)}
        ><Heart aria-hidden="true" fill={isFavorite ? 'currentColor' : 'none'} /></button>}
        {discount && <span className="sale-badge">-{discount}%</span>}
      </div>
      <div className="product-card__content">
        <button className="product-card__name" type="button" onClick={() => onPreview(product)}>{product.name}</button>
        <div className="product-card__price-row">
          <strong>{formatPrice(product.price)}</strong>
          {discount && <del>{formatPrice(product.originalPrice)}</del>}
        </div>
        <div className="product-card__meta">{product.isDemo ? <><span>Đã bán {formatSold(product.soldCount)}</span><span className="sample-label">Mẫu</span></> : <span>{product.categoryLabel}</span>}</div>
      </div>
    </article>
  )
}

function CategoryCarousel({ category, items, favoriteIds, onFavorite, onPreview, canFavorite, isSearching }) {
  const railRef = useRef(null)
  const [canGoLeft, setCanGoLeft] = useState(false)
  const [canGoRight, setCanGoRight] = useState(true)
  const Icon = categoryIcon[category.icon] || categoryIcon[category.id] || Shirt
  const updateButtons = () => {
    const rail = railRef.current
    if (!rail) return
    setCanGoLeft(rail.scrollLeft > 4)
    setCanGoRight(rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4)
  }
  useEffect(() => {
    const rail = railRef.current
    if (!rail) return undefined
    updateButtons()
    const observer = new ResizeObserver(updateButtons)
    observer.observe(rail)
    return () => observer.disconnect()
  }, [items.length])
  const scroll = (direction) => {
    const rail = railRef.current
    if (!rail) return
    rail.scrollBy({ left: direction * Math.max(rail.clientWidth * 0.78, 250), behavior: 'smooth' })
  }

  return (
    <section className="category-section" id={category.id} aria-labelledby={`heading-${category.id}`}>
      <div className="category-heading">
        <div className="category-heading__main">
          <span className={`category-icon category-icon--${category.id}`}><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
          <div><h2 id={`heading-${category.id}`}>{category.title}</h2><p>{category.subtitle}</p></div>
        </div>
        <a className="text-link" href={`#${category.id}-products`} onClick={(event) => {
          event.preventDefault()
          railRef.current?.scrollTo({ left: railRef.current.scrollWidth, behavior: 'smooth' })
        }}>Xem tất cả <ArrowRight size={16} aria-hidden="true" /></a>
      </div>
      <div className="carousel-shell">
        <button className="carousel-arrow carousel-arrow--left" type="button" aria-label={`Cuộn ${category.title} sang trái`} disabled={!canGoLeft} onClick={() => scroll(-1)}><ChevronLeft aria-hidden="true" /></button>
        <div className="product-rail" ref={railRef} id={`${category.id}-products`} tabIndex={0} aria-label={`Sản phẩm ${category.title}, sắp xếp theo lượt bán giảm dần`} onScroll={updateButtons}>
          {items.length === 0
            ? <p className="empty-state">{isSearching ? 'Không tìm thấy sản phẩm phù hợp trong danh mục này.' : 'Danh mục hiện chưa có sản phẩm.'}</p>
            : items.map((product) => <ProductCard key={product.id} product={product} isFavorite={favoriteIds.has(product.id)} onFavorite={onFavorite} onPreview={onPreview} canFavorite={canFavorite} />)}
        </div>
        <button className="carousel-arrow carousel-arrow--right" type="button" aria-label={`Cuộn ${category.title} sang phải`} disabled={!canGoRight} onClick={() => scroll(1)}><ChevronRight aria-hidden="true" /></button>
      </div>
    </section>
  )
}

const footerGroups = [
  { title: 'Hỗ trợ khách hàng', items: ['Trung tâm trợ giúp', 'Hướng dẫn mua hàng', 'Chính sách đổi trả', 'Chính sách bảo hành', 'Chính sách vận chuyển', 'Câu hỏi thường gặp'] },
  { title: 'Thông tin cửa hàng', items: ['Về chúng tôi', 'Hệ thống cửa hàng', 'Tuyển dụng', 'Tin tức', 'Liên hệ'] },
  { title: 'Chính sách', items: ['Chính sách bảo mật', 'Điều khoản sử dụng', 'Chính sách thanh toán', 'Chính sách giao hàng', 'Chính sách hoàn tiền'] },
]

function NewsletterForm() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const handleSubmit = (event) => {
    event.preventDefault()
    if (!event.currentTarget.reportValidity()) return
    setMessage('Đây là bản xem trước; đăng ký email chưa được kết nối.')
  }
  return (
    <form className="newsletter-form" onSubmit={handleSubmit}>
      <label htmlFor="newsletter-email">Đăng ký nhận tin khuyến mãi</label>
      <p>Nhận thông tin bộ sưu tập mới và ưu đãi từ T-clothes.</p>
      <div className="newsletter-form__control">
        <Mail size={17} aria-hidden="true" />
        <input id="newsletter-email" type="email" name="email" required value={email} onChange={(event) => { setEmail(event.target.value); setMessage('') }} placeholder="Nhập email của bạn" />
        <button className="button button--primary" type="submit">Đăng ký</button>
      </div>
      <p className="newsletter-status" role="status">{message}</p>
    </form>
  )
}

function Footer({ onDialog, isDemo }) {
  return (
    <footer className="site-footer">
      <div className="footer-main page-container">
        <section className="footer-brand" aria-labelledby="footer-brand-title">
          <h2 id="footer-brand-title" className="sr-only">Thông tin thương hiệu</h2>
          <Logo />
          <p>T-clothes — thời trang dễ phối cho mọi thành viên trong gia đình. Khám phá những lựa chọn cho mỗi ngày.</p>
          <ul className="contact-list">
            <li><MapPin size={16} aria-hidden="true" /><span>Địa chỉ cửa hàng: Đang cập nhật</span></li>
            <li><Mail size={16} aria-hidden="true" /><span>Email hỗ trợ: Đang cập nhật</span></li>
            <li><span className="contact-phone" aria-hidden="true">☎</span><span>Hotline: Đang cập nhật</span></li>
          </ul>
          <div className="social-list" aria-label="Kênh mạng xã hội">
            <button type="button" aria-label="Facebook — đường dẫn đang cập nhật" onClick={() => onDialog({ type: 'social' })}><SocialGlyph type="facebook" /></button>
            <button type="button" aria-label="Instagram — đường dẫn đang cập nhật" onClick={() => onDialog({ type: 'social' })}><SocialGlyph type="instagram" /></button>
            <button type="button" aria-label="TikTok — đường dẫn đang cập nhật" onClick={() => onDialog({ type: 'social' })}><SocialGlyph type="tiktok" /></button>
          </div>
        </section>
        {footerGroups.map((group) => (
          <nav className="footer-links" key={group.title} aria-label={group.title}>
            <h2>{group.title}</h2>
            <ul>{group.items.map((item) => <li key={item}><span title="Trang này chưa được triển khai">{item}<small>Đang cập nhật</small></span></li>)}</ul>
          </nav>
        ))}
        <section className="footer-checkout" aria-labelledby="checkout-title">
          <h2 id="checkout-title">Thanh toán &amp; đăng ký</h2>
          <p className="payment-caption">Phương thức dự kiến, chưa tích hợp thanh toán.</p>
          <div className="payment-list" aria-label="Phương thức thanh toán dự kiến">
            <span className="payment-logo payment-logo--visa">VISA</span><span className="payment-logo payment-logo--master"><i /><i /> <span>mastercard</span></span><span className="payment-logo payment-logo--cod">COD</span><span className="payment-logo payment-logo--momo">MoMo</span>
          </div>
          <NewsletterForm />
        </section>
      </div>
      <div className="footer-bottom">
        <div className="page-container"><span>© {new Date().getFullYear()} T-clothes. Bảo lưu mọi quyền.</span><span>Thông tin pháp lý: Đang cập nhật</span>{isDemo && <span className="footer-demo-label">Website bản xem trước · Dữ liệu minh họa</span>}</div>
      </div>
    </footer>
  )
}

function AppDialog({ dialog, onClose, favoriteProducts, cartItems, cartError, addStatus, onCartQuantity, onAddToCart, onCheckout, onNavigateAuth, onAccountNavigate, accountLabel, isAuthenticated, canCart, isDemo }) {
  const ref = useRef(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    if (dialog && !element.open) element.showModal()
    if (!dialog && element.open) element.close()
  }, [dialog])
  const titleByType = {
    cart: 'Giỏ hàng',
    favorites: 'Sản phẩm yêu thích',
    menu: 'Danh mục',
    social: 'Kênh mạng xã hội',
    product: dialog?.product?.name || 'Thông tin sản phẩm',
  }

  return (
    <dialog ref={ref} className={`app-dialog ${dialog?.type === 'menu' ? 'app-dialog--drawer' : ''}`} aria-labelledby="dialog-heading" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="dialog-topline"><span className="dialog-brand">T-clothes</span><button type="button" className="close-button" aria-label="Đóng" onClick={onClose}><X aria-hidden="true" /></button></div>
      <div className="dialog-content">
        <h2 id="dialog-heading">{dialog ? titleByType[dialog.type] : ''}</h2>
        {dialog?.type === 'product' && <ProductDialog product={dialog.product} canCart={canCart} onAddToCart={onAddToCart} addStatus={addStatus} />}
        {dialog?.type === 'cart' && <CartDialog items={cartItems} error={cartError} isDemo={isDemo} isAuthenticated={isAuthenticated} onQuantity={onCartQuantity} onCheckout={onCheckout} />}
        {dialog?.type === 'favorites' && <div className="favorite-dialog-list">{favoriteProducts.length ? favoriteProducts.map((product) => <div className="favorite-dialog-item" key={product.id}><SafeImage src={product.image} alt="" /><span>{product.name}</span><strong>{formatPrice(product.price)}</strong></div>) : <div className="dialog-message"><Heart aria-hidden="true" /><p>{isDemo ? 'Danh sách yêu thích mẫu sẽ mất khi tải lại trang.' : 'Bạn chưa lưu sản phẩm yêu thích nào.'}</p></div>}</div>}
        {dialog?.type === 'social' && <div className="dialog-message"><Sparkles aria-hidden="true" /><p>Đường dẫn mạng xã hội của cửa hàng đang được cập nhật.</p></div>}
        {dialog?.type === 'menu' && (
          <nav className="drawer-nav" aria-label="Điều hướng nhanh">
            {categories.map((category) => (
              <a key={category.id} href={`#${category.id}`} onClick={(event) => { event.preventDefault(); onClose(); document.getElementById(category.id)?.scrollIntoView({ behavior: 'smooth' }) }}>
                <span>{category.title}</span><ArrowRight aria-hidden="true" />
              </a>
            ))}
            <div className="drawer-auth-actions">
              {isAuthenticated
                ? <button type="button" className="button button--primary" onClick={() => { onClose(); onAccountNavigate() }}>{accountLabel}</button>
                : <><button type="button" className="button button--primary" onClick={() => { onClose(); onNavigateAuth('login') }}>Đăng nhập</button><button type="button" className="button button--outline" onClick={() => { onClose(); onNavigateAuth('register') }}>Đăng ký</button></>}
            </div>
            <div className="drawer-note">Thời trang dễ phối cho mọi thành viên trong gia đình.</div>
          </nav>
        )}
      </div>
    </dialog>
  )
}

function CartDialog({ items, error, isDemo, isAuthenticated, onQuantity, onCheckout }) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  return (
    <div className="cart-dialog">
      {error && <p className="workspace-form__status is-error" role="alert">{error}</p>}
      {!items.length ? <div className="dialog-message"><ShoppingBag aria-hidden="true" /><p>Giỏ hàng đang trống.</p></div> : <>
        <div className="cart-dialog__items">{items.map((item) => <article className="cart-dialog__item" key={item.id}>
          <SafeImage src={item.image} alt={item.imageAlt || item.name} />
          <div className="cart-dialog__item-info"><strong>{item.name}</strong>{item.sku && <small>SKU: {item.sku}</small>}<strong>{formatPrice(item.price)}</strong>
            <div className="cart-quantity"><button type="button" aria-label={`Giảm ${item.name}`} onClick={() => onQuantity(item, item.quantity - 1)}>−</button><span>{item.quantity}</span><button type="button" aria-label={`Tăng ${item.name}`} onClick={() => onQuantity(item, item.quantity + 1)}>+</button><button type="button" className="cart-remove" onClick={() => onQuantity(item, 0)}>Xóa</button></div>
          </div>
        </article>)}</div>
        <div className="cart-dialog__total"><span>Tạm tính</span><strong>{formatPrice(subtotal)}</strong></div>
        {isDemo && <p className="dialog-disclaimer">Giỏ hàng dùng dữ liệu minh họa trong development.</p>}
        <button type="button" className="button button--primary cart-checkout-button" onClick={onCheckout}>{isAuthenticated ? 'Tiến hành đặt hàng' : 'Đăng nhập để đặt hàng'} <ArrowRight size={16} /></button>
      </>}
    </div>
  )
}

function ProductDialog({ product, canCart, onAddToCart, addStatus }) {
  const variants = product?.variants || []
  const [variantId, setVariantId] = useState(product?.variantId || variants[0]?.id || '')
  useEffect(() => setVariantId(product?.variantId || variants[0]?.id || ''), [product?.id])
  if (!product) return null
  const selectedVariant = variants.find((variant) => variant.id === variantId)
  const price = selectedVariant?.price ?? product.price
  const discount = product.originalPrice && product.originalPrice > price
    ? Math.round((1 - price / product.originalPrice) * 100)
    : null
  return (
    <div className="product-dialog">
      <SafeImage key={product.id} className="product-dialog__image" src={product.image} alt={product.imageAlt || product.name} />
      <div><span className="product-dialog__eyebrow">{product.isDemo ? 'Sản phẩm mẫu' : 'Sản phẩm T-clothes'}</span><h3>{product.name}</h3><div className="product-dialog__price"><strong>{formatPrice(price)}</strong>{discount && <del>{formatPrice(product.originalPrice)}</del>}</div>{product.productCode && <p className="product-dialog__sku">Mã sản phẩm: {product.productCode}</p>}{product.isDemo && <p>Đã bán minh họa: {formatSold(product.soldCount)}</p>}{product.description && <p>{product.description}</p>}
        {variants.length > 1 && <label className="product-variant-select"><span>Chọn phân loại</span><select value={variantId} onChange={(event) => setVariantId(event.target.value)}>{variants.map((variant) => <option value={variant.id} key={variant.id}>{Object.entries(variant.attributes || {}).map(([key, value]) => `${key}: ${value}`).join(' · ') || variant.sku}</option>)}</select></label>}
        {variants.length === 1 && <p className="product-dialog__sku">SKU: {variants[0].sku}</p>}
        <p className="dialog-disclaimer">{product.isDemo ? 'Thông tin và giá chỉ để minh họa.' : 'Tồn kho được kiểm tra lại khi đặt hàng.'}</p>
        {canCart && <div className="product-dialog__actions"><button className="button button--primary" type="button" disabled={!product.isDemo && !selectedVariant} onClick={() => onAddToCart(product, selectedVariant?.id || product.id)}><ShoppingBag size={16} /> Thêm vào giỏ</button>{addStatus && <span role="status">{addStatus}</span>}</div>}
      </div>
    </div>
  )
}

function roleHomeFromPermissions(permissions) {
  if (hasPermission(permissions, PERMISSION.managementAccess)) return '/management'
  if (hasPermission(permissions, PERMISSION.accountAccess)) return '/account'
  return '/'
}

function postAuthPath(permissions, requestedPath) {
  const fallback = roleHomeFromPermissions(permissions)
  const target = safeInternalPath(requestedPath, fallback)
  if (target.startsWith('/management') && !hasPermission(permissions, PERMISSION.managementAccess)) return fallback
  if (target.startsWith('/account') && !hasPermission(permissions, PERMISSION.accountAccess)) return fallback
  return target
}

function AuthEntryRoute({ mode, initialSubView = 'auth' }) {
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const requestedPath = new URLSearchParams(location.search).get('next')
  const initialStatus = location.state?.authStatus || null
  const initialIdentifier = location.state?.loginIdentifier || ''

  if (auth.status === 'loading') return <AuthLoadingState />
  if (auth.status === 'authenticated') return <Navigate to={postAuthPath(auth.permissions, requestedPath)} replace />

  return (
    <AuthPage
      mode={mode}
      initialSubView={initialSubView}
      initialStatus={initialStatus}
      initialIdentifier={initialIdentifier}
      googleNextPath={requestedPath || roleHomeFromPermissions(auth.permissions)}
      onModeChange={(nextMode, options) => navigate(`${nextMode === 'register' ? '/dang-ky' : '/dang-nhap'}${location.search}`, options)}
      onBackToLogin={() => navigate(`/dang-nhap${location.search}`)}
      onBackHome={() => navigate('/')}
      onAuthSuccess={(access) => navigate(postAuthPath(access?.permissions || [], requestedPath), { replace: true })}
    />
  )
}

function PasswordResetRoute() {
  const auth = useAuth()
  const navigate = useNavigate()
  if (auth.status === 'loading') return <AuthLoadingState />
  return <AuthPage mode="login" initialSubView="reset" onBackHome={() => navigate('/')} onAuthSuccess={(access) => navigate(roleHomeFromPermissions(access?.permissions || []), { replace: true })} />
}

function AuthCallbackRoute() {
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [requestedPath] = useState(() => new URLSearchParams(location.search).get('next') || window.sessionStorage.getItem('tclothes:oauth-next'))
  useEffect(() => {
    if (auth.status !== 'loading') window.sessionStorage.removeItem('tclothes:oauth-next')
  }, [auth.status])
  if (auth.status === 'loading') return <AuthLoadingState />
  if (auth.status === 'authenticated') return <Navigate to={postAuthPath(auth.permissions, requestedPath)} replace />
  return <AuthPage mode="login" onBackHome={() => navigate('/')} />
}

function RouteTitle() {
  const location = useLocation()
  useEffect(() => {
    const path = location.pathname
    let title = 'T-clothes — Thời trang cho mọi khoảnh khắc'
    if (path === '/dang-ky' || path === '/register') title = 'Đăng ký — T-clothes'
    else if (path === '/dang-nhap' || path === '/login') title = 'Đăng nhập — T-clothes'
    else if (path === '/quen-mat-khau' || path === '/forgot-password') title = 'Khôi phục mật khẩu — T-clothes'
    else if (path === '/reset-password') title = 'Đặt lại mật khẩu — T-clothes'
    else if (path.startsWith('/management')) title = 'Quản lý cửa hàng — T-clothes'
    else if (path.startsWith('/account')) title = 'Tài khoản — T-clothes'
    document.title = title
  }, [location.pathname])
  return <Outlet />
}

function ShopLayout() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [favoriteIds, setFavoriteIds] = useState(() => new Set())
  const [favoriteError, setFavoriteError] = useState('')
  const [dialog, setDialog] = useState(null)
  const [catalogState, setCatalogState] = useState(() => !isSupabaseConfigured && import.meta.env.DEV ? 'demo' : isSupabaseConfigured ? 'loading' : 'unconfigured')
  const [catalogProducts, setCatalogProducts] = useState(() => !isSupabaseConfigured && import.meta.env.DEV ? productsByCategory : emptyProductsByCategory())
  const [storefrontBanners, setStorefrontBanners] = useState([])
  const [storefrontStoreId, setStorefrontStoreId] = useState(() => !isSupabaseConfigured && import.meta.env.DEV ? 'preview' : null)
  const [cart, setCart] = useState({ cartId: null, items: [] })
  const [cartError, setCartError] = useState('')
  const [cartLoading, setCartLoading] = useState(false)
  const [addStatus, setAddStatus] = useState(null)
  const demoCatalog = catalogState === 'demo'
  const allProducts = useMemo(() => Object.values(catalogProducts).flat(), [catalogProducts])
  const favoriteProducts = allProducts.filter((product) => favoriteIds.has(product.id))
  const cartCount = cart.items.reduce((sum, item) => sum + item.quantity, 0)
  const canFavorite = auth.hasPermission(PERMISSION.favoriteManage)
  const canCart = auth.status !== 'authenticated' || auth.hasPermission(PERMISSION.cartManage)
  const canManage = auth.hasPermission(PERMISSION.managementAccess)
  const canAccount = auth.hasPermission(PERMISSION.accountAccess)
  const accountLabel = canManage ? 'Quản lý' : canAccount ? 'Tài khoản' : 'Đăng nhập'
  const accountPath = canManage ? '/management' : canAccount ? '/account' : '/account'

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    let active = true
    loadStorefrontCatalog()
      .then(({ store, productsByCategory: loadedProducts, banners = [] }) => {
        if (!active) return
        setStorefrontStoreId(store?.id || null)
        setCatalogProducts(loadedProducts)
        setStorefrontBanners(banners)
        setCatalogState(Object.values(loadedProducts).some((items) => items.length > 0) ? 'ready' : 'empty')
      })
      .catch(() => {
        if (active) setCatalogState('error')
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!storefrontStoreId) {
      setCart({ cartId: null, items: [] })
      return undefined
    }
    let active = true
    setCartLoading(true)
    setCartError('')
    const userId = auth.status === 'authenticated' ? auth.user?.id : null
    const cartRequest = userId
      ? mergeGuestCartIntoCustomer(storefrontStoreId, userId)
      : loadCart(storefrontStoreId, null)
    cartRequest
      .then((result) => { if (active) setCart(result) })
      .catch(() => { if (active) setCartError('Không tải được giỏ hàng.') })
      .finally(() => { if (active) setCartLoading(false) })
    return () => { active = false }
  }, [auth.status, auth.user?.id, storefrontStoreId])

  useEffect(() => {
    if (demoCatalog) return undefined
    if (!canFavorite || !auth.user?.id) {
      setFavoriteIds(new Set())
      return undefined
    }
    let active = true
    loadFavoriteIds(auth.user.id)
      .then((ids) => { if (active) setFavoriteIds(ids) })
      .catch(() => { if (active) setFavoriteError('Không tải được danh sách yêu thích.') })
    return () => { active = false }
  }, [auth.user?.id, canFavorite, demoCatalog])

  const filteredByCategory = useMemo(() => Object.fromEntries(categories.map((category) => [
    category.id,
    (catalogProducts[category.id] || []).filter((product) => `${product.name} ${category.title}`.toLocaleLowerCase('vi').includes(submittedQuery.toLocaleLowerCase('vi'))),
  ])), [catalogProducts, submittedQuery])

  const navigateView = (view) => {
    setDialog(null)
    navigate(view === 'register' ? '/dang-ky' : '/dang-nhap')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
  const navigateAccount = () => {
    if (canManage || canAccount) navigate(accountPath)
    else navigate('/dang-nhap?next=%2Faccount')
  }
  const submitSearch = (event) => {
    event.preventDefault()
    setSubmittedQuery(query.trim())
    if (query.trim()) document.getElementById('women')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const toggleFavorite = async (productId) => {
    const selected = !favoriteIds.has(productId)
    setFavoriteError('')
    if (!demoCatalog) {
      if (!auth.user?.id || !canFavorite) return
      try {
        await saveFavorite(auth.user.id, productId, selected)
      } catch {
        setFavoriteError('Không thể cập nhật yêu thích. Hãy thử lại sau.')
        return
      }
    }
    setFavoriteIds((current) => {
      const next = new Set(current)
      if (selected) next.add(productId)
      else next.delete(productId)
      return next
    })
  }
  const handleAddToCart = async (product, variantId) => {
    setAddStatus({ id: product.id, message: 'Đang thêm vào giỏ...' })
    setCartError('')
    try {
      const result = await addCartItem({
        storeId: storefrontStoreId,
        userId: auth.status === 'authenticated' ? auth.user?.id : null,
        product,
        variantId,
      })
      setCart(result)
      setAddStatus({ id: product.id, message: 'Đã thêm vào giỏ.' })
    } catch {
      setAddStatus({ id: product.id, message: 'Không thể thêm sản phẩm. Kiểm tra SKU và kết nối.' })
    }
  }
  const handleCartQuantity = async (item, quantity) => {
    if (!storefrontStoreId) return
    setCartError('')
    try {
      const result = await changeCartItem({
        storeId: storefrontStoreId,
        userId: auth.status === 'authenticated' ? auth.user?.id : null,
        item,
        quantity,
      })
      setCart(result)
    } catch {
      setCartError('Không cập nhật được số lượng. Hãy tải lại giỏ hàng rồi thử lại.')
    }
  }
  const handleCheckout = () => {
    setDialog(null)
    if (auth.status === 'authenticated' && auth.hasPermission(PERMISSION.checkoutCreate)) navigate('/account/checkout')
    else navigate('/dang-nhap?next=%2Faccount%2Fcheckout')
  }
  const navigateCategory = (event, id) => {
    event.preventDefault()
    setSubmittedQuery('')
    setQuery('')
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const navigateHome = (event) => {
    event?.preventDefault()
    navigate('/')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  return (
    <>
      <a href="#main-content" className="skip-link">Bỏ qua điều hướng</a>
      <Header query={query} setQuery={setQuery} onSearch={submitSearch} favoriteCount={favoriteIds.size} cartCount={cartCount} onDialog={setDialog} onCategoryNavigate={navigateCategory} onNavigateAuth={navigateView} onAccountNavigate={navigateAccount} onHome={navigateHome} canFavorite={canFavorite} canCart={canCart} accountLabel={accountLabel} />
      <Outlet context={{ query, setQuery, submittedQuery, setSubmittedQuery, filteredByCategory, favoriteIds, toggleFavorite, setDialog, navigateCategory, canFavorite, catalogState, demoCatalog, favoriteError, storefrontBanners }} />
      <Footer onDialog={setDialog} isDemo={demoCatalog} />
      <AppDialog dialog={dialog} onClose={() => setDialog(null)} favoriteProducts={favoriteProducts} cartItems={cart.items} cartError={cartError || (cartLoading ? 'Đang tải giỏ hàng...' : '')} addStatus={addStatus && dialog?.product?.id && addStatus.id === dialog.product.id ? addStatus.message : ''} onCartQuantity={handleCartQuantity} onAddToCart={handleAddToCart} onCheckout={handleCheckout} onNavigateAuth={navigateView} onAccountNavigate={navigateAccount} accountLabel={accountLabel} isAuthenticated={auth.status === 'authenticated'} canCart={canCart} isDemo={demoCatalog} />
    </>
  )
}

function StorefrontHome() {
  const { query, setQuery, submittedQuery, setSubmittedQuery, filteredByCategory, favoriteIds, toggleFavorite, setDialog, navigateCategory, canFavorite, catalogState, demoCatalog, favoriteError, storefrontBanners } = useOutletContext()
  return (
    <main id="main-content">
      <HeroSlider onCategoryNavigate={navigateCategory} isDemo={demoCatalog} banners={storefrontBanners} />
      {catalogState === 'loading' && <p className="search-summary page-container" role="status">Đang tải sản phẩm từ cửa hàng...</p>}
      {catalogState === 'unconfigured' && <p className="search-summary page-container" role="status">Catalog chưa được kết nối. Cấu hình Supabase để hiển thị sản phẩm cửa hàng.</p>}
      {catalogState === 'error' && <p className="search-summary page-container" role="alert">Không thể tải catalog. Kiểm tra kết nối Supabase và áp dụng các migration.</p>}
      {catalogState === 'empty' && <p className="search-summary page-container" role="status">Cửa hàng hiện chưa có sản phẩm được đăng bán.</p>}
      {favoriteError && <p className="search-summary page-container" role="alert">{favoriteError}</p>}
      {submittedQuery && <div className="search-summary page-container" role="status">Đang lọc theo “{submittedQuery}”. <button type="button" onClick={() => { setQuery(''); setSubmittedQuery('') }}>Xóa tìm kiếm</button></div>}
      <div className="catalog page-container">
        {categories.map((category) => <CategoryCarousel key={category.id} category={category} items={filteredByCategory[category.id]} favoriteIds={favoriteIds} onFavorite={toggleFavorite} onPreview={(product) => setDialog({ type: 'product', product })} canFavorite={canFavorite} isSearching={Boolean(submittedQuery)} />)}
      </div>
      <span className="sr-only">Từ khóa tìm kiếm hiện tại: {query}</span>
    </main>
  )
}

function NotFoundRoute() {
  return <main className="route-state page-container" id="main-content"><span className="route-state__eyebrow">T-clothes</span><h1>Không tìm thấy trang</h1><p>Đường dẫn này chưa tồn tại hoặc tính năng chưa được xây dựng.</p><Link className="button button--primary" to="/">Về trang chủ</Link></main>
}

export default function App() {
  return (
    <Routes>
      <Route element={<RouteTitle />}>
        <Route element={<ShopLayout />}><Route index element={<StorefrontHome />} /></Route>
        <Route path="/dang-nhap" element={<AuthEntryRoute mode="login" />} />
        <Route path="/login" element={<AuthEntryRoute mode="login" />} />
        <Route path="/dang-ky" element={<AuthEntryRoute mode="register" />} />
        <Route path="/register" element={<AuthEntryRoute mode="register" />} />
        <Route path="/quen-mat-khau" element={<AuthEntryRoute mode="login" initialSubView="forgot" />} />
        <Route path="/forgot-password" element={<AuthEntryRoute mode="login" initialSubView="forgot" />} />
        <Route path="/reset-password" element={<PasswordResetRoute />} />
        <Route path="/auth/callback" element={<AuthCallbackRoute />} />

        <Route path="/account" element={<ProtectedRoute permission={PERMISSION.accountAccess}><AccountLayout /></ProtectedRoute>}>
          <Route index element={<AccountDashboard />} />
          <Route path="profile" element={<ProtectedRoute permission={PERMISSION.profileUpdateOwn}><WorkspacePage /></ProtectedRoute>} />
          <Route path="checkout" element={<ProtectedRoute permission={PERMISSION.checkoutCreate}><WorkspacePage /></ProtectedRoute>} />
          <Route path="orders" element={<ProtectedRoute permission={PERMISSION.orderViewOwn}><WorkspacePage /></ProtectedRoute>} />
          <Route path="orders/:id" element={<ProtectedRoute permission={PERMISSION.orderViewOwn}><WorkspacePage /></ProtectedRoute>} />
          <Route path="favorites" element={<ProtectedRoute permission={PERMISSION.favoriteManage}><WorkspacePage /></ProtectedRoute>} />
          <Route path="messages" element={<ProtectedRoute permission={PERMISSION.chatSend}><ChatPage customerView /></ProtectedRoute>} />
          <Route path="addresses" element={<ProtectedRoute permission={PERMISSION.customerAddressManage}><WorkspacePage /></ProtectedRoute>} />
          <Route path="*" element={<NotFoundRoute />} />
        </Route>

        <Route path="/management" element={<ProtectedRoute permission={PERMISSION.managementAccess}><ManagementLayout /></ProtectedRoute>}>
          <Route index element={<WorkspacePage />} />
          <Route path="products" element={<ProtectedRoute permission={PERMISSION.productView}><WorkspacePage /></ProtectedRoute>} />
          <Route path="products/:id" element={<ProtectedRoute permission={PERMISSION.productView}><WorkspacePage /></ProtectedRoute>} />
          <Route path="categories" element={<ProtectedRoute permission={PERMISSION.categoryManage}><WorkspacePage /></ProtectedRoute>} />
          <Route path="inventory" element={<ProtectedRoute permission={PERMISSION.inventoryView}><WorkspacePage /></ProtectedRoute>} />
          <Route path="orders" element={<ProtectedRoute permission={PERMISSION.orderManage}><WorkspacePage /></ProtectedRoute>} />
          <Route path="orders/:id" element={<ProtectedRoute permission={PERMISSION.orderManage}><WorkspacePage /></ProtectedRoute>} />
          <Route path="messages" element={<ProtectedRoute permission={PERMISSION.chatViewAssigned}><ChatPage /></ProtectedRoute>} />
          <Route path="staff" element={<ProtectedRoute permission={PERMISSION.staffManage}><WorkspacePage /></ProtectedRoute>} />
          <Route path="banners" element={<ProtectedRoute permission={PERMISSION.bannerManage}><WorkspacePage /></ProtectedRoute>} />
          <Route path="promotions" element={<ProtectedRoute permission={PERMISSION.promotionManage}><WorkspacePage /></ProtectedRoute>} />
          <Route path="reports" element={<ProtectedRoute permission={PERMISSION.reportRevenueView}><WorkspacePage /></ProtectedRoute>} />
          <Route path="settings" element={<ProtectedRoute permission={PERMISSION.storeSettingsManage}><WorkspacePage /></ProtectedRoute>} />
          <Route path="audit-logs" element={<ProtectedRoute permission={PERMISSION.auditView}><WorkspacePage /></ProtectedRoute>} />
          <Route path="*" element={<NotFoundRoute />} />
        </Route>
        <Route path="*" element={<NotFoundRoute />} />
      </Route>
    </Routes>
  )
}
