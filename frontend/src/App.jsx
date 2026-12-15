import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useOutletContext } from 'react-router'
import {
  ArrowLeft,
  ArrowRight,
  Baby,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flower2,
  Heart,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Search,
  Shirt,
  ShoppingBag,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import AuthPage from './components/AuthPage'
import { BrandLogoWordmark } from './components/BrandMark'
import { RoleBadge } from './components/RoleBadge'
import { SupportChatWidget } from './components/SupportChatWidget'
import { computeStaggerStyle, useRevealOnce } from './utils/scrollReveal'
import { HERO_AUTOPLAY_INTERVAL_MS, useHeroSlider } from './utils/heroSlider'
import { categoryTree as defaultCategoryTree, formatPrice, formatSold, productsByCategory } from './data/products'
import { productMatchesCategoryFilter } from './data/categories'
import { AuthLoadingState, ProtectedRoute } from './auth/ProtectedRoute'
import { PERMISSION, hasPermission, resolvePostAuthDestination, roleHomeFromPermissions } from './auth/permissions'
import { useAuth } from './auth/AuthProvider'
import AccountLayout from './layouts/AccountLayout'
import ManagementLayout from './layouts/ManagementLayout'
import { AccountDashboard } from './pages/WorkspacePages'
import ChatPage from './pages/ChatPage'
import FooterInfoPage from './pages/FooterInfoPage'
import WorkspacePage from './pages/WorkspacePages'
import { FOOTER_GROUPS, getAllFooterPages, getFooterPageByPath } from './data/footerPages'
import { currentTabId, isSupabaseConfigured } from './services/supabaseClient'
import { clearOAuthNextPath, readOAuthNextPath } from './utils/authStorage'
import { emptyProductsByCategory, loadFavoriteIds, loadPublicStoreInfo, loadStorefrontCatalog, setFavorite as saveFavorite } from './services/storefrontService'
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

function Header({
  categoryTree,
  query,
  setQuery,
  onSearch,
  favoriteCount,
  cartCount,
  onDialog,
  onCategoryNavigate,
  onAccountNavigate,
  onHome,
  canFavorite,
  canCart,
  accountLabel,
  isAuthenticated = false,
  authRole = null,
  branchName = '',
  needsBranchAssignment = false,
}) {
  const [openRootId, setOpenRootId] = useState(null)
  const [hoveredGroupId, setHoveredGroupId] = useState(null)
  const closeTimerRef = useRef(null)
  const headerRef = useRef(null)

  const activeRoot = useMemo(
    () => categoryTree.find((category) => category.id === openRootId) || null,
    [categoryTree, openRootId],
  )
  const activeGroup = useMemo(
    () => activeRoot?.groups?.find((group) => group.id === hoveredGroupId) || activeRoot?.groups?.[0] || null,
    [activeRoot, hoveredGroupId],
  )

  const cancelCloseMenu = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  const closeMenuNow = () => {
    cancelCloseMenu()
    setOpenRootId(null)
    setHoveredGroupId(null)
  }

  const scheduleCloseMenu = () => {
    cancelCloseMenu()
    closeTimerRef.current = window.setTimeout(() => {
      setOpenRootId(null)
      setHoveredGroupId(null)
    }, 150)
  }

  const openRootMenu = (category) => {
    cancelCloseMenu()
    setOpenRootId(category.id)
    setHoveredGroupId((current) => (
      category.groups?.some((group) => group.id === current)
        ? current
        : (category.groups?.[0]?.id || null)
    ))
  }

  useEffect(() => () => cancelCloseMenu(), [])

  useEffect(() => {
    if (!openRootId) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closeMenuNow()
    }
    const handlePointerDown = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        closeMenuNow()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [openRootId])

  return (
    <header className="site-header" ref={headerRef}>
      <div className="header-main page-container">
        <Logo onClick={onHome} />
        <nav className="primary-nav" aria-label="Danh mục sản phẩm" onMouseLeave={scheduleCloseMenu}>
          {categoryTree.map((category) => {
            const isOpen = openRootId === category.id
            return (
              <div
                key={category.id}
                className={`nav-item ${isOpen ? 'is-open' : ''}`}
                onMouseEnter={() => openRootMenu(category)}
              >
                <a
                  href={`#${category.id}`}
                  aria-expanded={isOpen}
                  aria-controls={`mega-menu-${category.id}`}
                  onFocus={() => openRootMenu(category)}
                  onClick={(event) => {
                    closeMenuNow()
                    onCategoryNavigate(event, category.id, null)
                  }}
                >
                  {category.title}<ChevronRight size={14} className="nav-chevron" aria-hidden="true" />
                </a>
              </div>
            )
          })}
        </nav>
        <div className="header-search"><SearchBar value={query} onChange={setQuery} onSubmit={onSearch} /></div>
        <div className="header-actions">
          {isAuthenticated && authRole && (
            <RoleBadge
              role={authRole}
              branchName={branchName}
              needsBranchAssignment={needsBranchAssignment}
              compact
              className="header-role-pill"
            />
          )}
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
      {isAuthenticated && authRole && (
        <div className="header-role-strip page-container">
          <button type="button" className="header-role-strip__btn" onClick={onAccountNavigate} aria-label={`${accountLabel} — mở khu vực tài khoản`}>
            <RoleBadge
              role={authRole}
              branchName={branchName}
              needsBranchAssignment={needsBranchAssignment}
              compact
            />
            <span className="header-role-strip__link">{accountLabel}<ChevronRight size={14} aria-hidden="true" /></span>
          </button>
        </div>
      )}

      {activeRoot && (
        <div
          id={`mega-menu-${activeRoot.id}`}
          className="mega-menu"
          role="region"
          aria-label={`Danh mục ${activeRoot.title}`}
          onMouseEnter={cancelCloseMenu}
          onMouseLeave={scheduleCloseMenu}
        >
          <div className="mega-menu__inner page-container">
            <div className="mega-menu__groups" aria-label={`Nhóm loại đồ ${activeRoot.title}`}>
              <div className="mega-menu__rail-head">
                <span>Loại danh mục đồ</span>
                <small>{activeRoot.groups.length} nhóm</small>
              </div>
              {activeRoot.groups.map((group) => {
                const isGroupActive = activeGroup?.id === group.id
                return (
                  <button
                    key={group.id}
                    type="button"
                    className={`mega-menu__group-btn ${isGroupActive ? 'is-active' : ''}`}
                    onMouseEnter={() => setHoveredGroupId(group.id)}
                    onFocus={() => setHoveredGroupId(group.id)}
                    onClick={(event) => {
                      closeMenuNow()
                      onCategoryNavigate(event, activeRoot.id, {
                        slug: group.slug,
                        title: group.title,
                        level: 2,
                      })
                    }}
                  >
                    <span>{group.title}</span>
                    <span className="mega-menu__group-meta">
                      <small>{group.items.length}</small>
                      <ChevronRight size={14} aria-hidden="true" />
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="mega-menu__panel">
              <div className="mega-menu__panel-head">
                <div>
                  <span className="mega-menu__eyebrow">{activeRoot.title}</span>
                  <h3>{activeGroup?.title || activeRoot.title}</h3>
                </div>
                {activeGroup && (
                  <a
                    className="text-link"
                    href={`#${activeRoot.id}`}
                    onClick={(event) => {
                      closeMenuNow()
                      onCategoryNavigate(event, activeRoot.id, {
                        slug: activeGroup.slug,
                        title: activeGroup.title,
                        level: 2,
                      })
                    }}
                  >
                    Xem tất cả {activeGroup.title} <ArrowRight size={15} aria-hidden="true" />
                  </a>
                )}
              </div>

              {activeGroup && (
                <div className="mega-menu__items">
                  {activeGroup.items.map((item) => (
                    <a
                      key={item.id}
                      href={`#${activeRoot.id}`}
                      className="mega-menu__item"
                      onClick={(event) => {
                        closeMenuNow()
                        onCategoryNavigate(event, activeRoot.id, {
                          slug: item.slug,
                          title: item.title,
                          groupTitle: activeGroup.title,
                          level: 3,
                        })
                      }}
                    >
                      <span>{item.title}</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              )}

              <div className="mega-menu__footer">
                <span>Di chuột đến từng loại danh mục để xem các loại sản phẩm tương ứng</span>
                <a
                  className="mega-menu__all-link"
                  href={`#${activeRoot.id}`}
                  onClick={(event) => {
                    closeMenuNow()
                    onCategoryNavigate(event, activeRoot.id, null)
                  }}
                >
                  Xem toàn bộ {activeRoot.title} ({activeRoot.groups.reduce((total, group) => total + group.items.length, 0)} loại)
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}

function HeroSliderShowcase({ slides, ariaLabel, isManaged = false }) {
  const slider = useHeroSlider(slides.length, HERO_AUTOPLAY_INTERVAL_MS)
  const heroReveal = useRevealOnce({ threshold: 0.01, rootMargin: '0px' })
  const current = slides[slider.activeIndex]
  const hasMultiple = slides.length > 1

  if (!current) return null

  return (
    <section
      ref={heroReveal.ref}
      className={`hero-slider ${isManaged ? 'hero-slider--managed' : ''} ${heroReveal.className}`}
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      {...slider.containerProps}
    >
      <div className={`hero-slider__frame reveal-card ${hasMultiple ? '' : 'hero-slider__frame--single'}`} style={computeStaggerStyle(0)}>
        {hasMultiple && (
          <button
            className="hero-arrow hero-arrow--left"
            type="button"
            aria-label={isManaged ? 'Banner trước' : 'Slide trước'}
            onClick={() => slider.move(-1)}
          >
            <ArrowLeft aria-hidden="true" />
          </button>
        )}

        <div
          className="hero-viewport"
          tabIndex={hasMultiple ? 0 : undefined}
          aria-label="Trình chiếu nổi bật; nhấn phím mũi tên trái hoặc phải để chuyển thẻ"
        >
          <div
            className="hero-track"
            style={{ transform: `translate3d(-${slider.activeIndex * 100}%, 0, 0)` }}
          >
            {slides.map((slide, index) => {
              const isActive = index === slider.activeIndex
              const HeadingTag = isActive ? 'h1' : 'h2'
              return (
                <div
                  key={slide.id}
                  className="hero-slide"
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${index + 1} / ${slides.length}: ${slide.title}`}
                  aria-hidden={!isActive}
                >
                  <article className={`hero-card hero-card--${slide.tone} ${isActive ? 'is-active' : 'is-inactive'}`}>
                    <div className="hero-card__body">
                      <div className="hero-card__copy">
                        <p className="eyebrow">
                          <span className="eyebrow__dot" />
                          <span>{slide.eyebrow}</span>
                        </p>
                        <HeadingTag className="hero-card__title" title={slide.title}>
                          {slide.title}
                        </HeadingTag>
                        <p className="hero-card__description" title={slide.description}>
                          {slide.description}
                        </p>
                      </div>
                      <div className="hero-card__actions">
                        {slide.isInternalRoute ? (
                          <Link
                            className="button button--primary"
                            to={slide.primaryHref}
                            tabIndex={isActive ? undefined : -1}
                          >
                            <span>{slide.primaryLabel}</span>
                            <ArrowRight size={17} aria-hidden="true" />
                          </Link>
                        ) : (
                          <a
                            className="button button--primary"
                            href={slide.primaryHref}
                            tabIndex={isActive ? undefined : -1}
                            onClick={slide.onPrimaryClick}
                          >
                            <span>{slide.primaryLabel}</span>
                            <ArrowRight size={17} aria-hidden="true" />
                          </a>
                        )}
                        {slide.secondaryLabel && (
                          <a
                            className="button button--outline"
                            href={slide.secondaryHref}
                            tabIndex={isActive ? undefined : -1}
                            onClick={slide.onSecondaryClick}
                          >
                            {slide.secondaryLabel}
                          </a>
                        )}
                      </div>
                      {slide.demoNote && <p className="hero__demo-note">{slide.demoNote}</p>}
                    </div>

                    <div className="hero-card__media">
                      <SafeImage
                        className="hero-card__image"
                        src={slide.image}
                        alt={slide.alt}
                        loading="eager"
                        fetchPriority={index === 0 ? 'high' : undefined}
                      />
                    </div>
                  </article>
                </div>
              )
            })}
          </div>
        </div>

        {hasMultiple && (
          <button
            className="hero-arrow hero-arrow--right"
            type="button"
            aria-label={isManaged ? 'Banner tiếp theo' : 'Slide tiếp theo'}
            onClick={() => slider.move(1)}
          >
            <ArrowRight aria-hidden="true" />
          </button>
        )}

        {hasMultiple && (
          <div className="hero-slider__footer">
            <div className="hero-dots" role="group" aria-label={isManaged ? 'Chọn banner' : 'Chọn slide'}>
              {slides.map((slide, index) => (
                <button
                  key={slide.id}
                  type="button"
                  className={`hero-dot ${index === slider.activeIndex ? 'is-active' : ''}`}
                  aria-label={`${isManaged ? 'Banner' : 'Slide'} ${index + 1}: ${slide.eyebrow}`}
                  aria-pressed={index === slider.activeIndex}
                  onClick={() => slider.goTo(index)}
                />
              ))}
            </div>
            <div className="hero-slider__meta" aria-hidden="true">
              <span className="hero-counter">
                {String(slider.activeIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
              </span>
              <span className={`hero-autoplay-badge ${slider.isAutoplayPaused ? 'is-paused' : ''}`}>
                {slider.prefersReducedMotion
                  ? 'Giảm chuyển động'
                  : slider.isAutoplayPaused
                    ? 'Đang tạm dừng'
                    : 'Tự chuyển 5s'}
              </span>
            </div>
          </div>
        )}
      </div>

      <span className="sr-only" aria-live="polite">
        {isManaged ? 'Banner' : 'Slide'} {slider.activeIndex + 1} trên {slides.length}: {current.title}
      </span>
    </section>
  )
}

function HeroSlider({ onCategoryNavigate, isDemo, banners = [] }) {
  const normalizedSlides = useMemo(
    () => heroSlides.map((slide) => {
      const secondaryCategory = slide.category === 'kids' ? 'baby' : slide.category === 'baby' ? 'kids' : slide.category
      return {
        id: slide.category,
        eyebrow: slide.eyebrow,
        title: slide.title,
        description: slide.description,
        image: slide.image,
        alt: slide.alt,
        tone: slide.tone,
        primaryLabel: slide.primary,
        primaryHref: `#${slide.category}`,
        onPrimaryClick: (event) => onCategoryNavigate(event, slide.category),
        secondaryLabel: slide.secondary,
        secondaryHref: `#${secondaryCategory}`,
        onSecondaryClick: (event) => onCategoryNavigate(event, secondaryCategory),
        demoNote: isDemo ? 'Bộ sưu tập và sản phẩm đang hiển thị là dữ liệu minh họa.' : '',
      }
    }),
    [isDemo, onCategoryNavigate],
  )

  if (banners.length) {
    return <ManagedBannerSlider banners={banners} onCategoryNavigate={onCategoryNavigate} />
  }

  return <HeroSliderShowcase slides={normalizedSlides} ariaLabel="Bộ sưu tập nổi bật" />
}

function ManagedBannerSlider({ banners, onCategoryNavigate }) {
  const normalizedBanners = useMemo(
    () => banners.map((banner) => {
      const targetUrl = String(banner.target_url || '#women').trim()
      const isHashCategory = targetUrl.startsWith('#') && targetUrl.length > 1
      const isInternalRoute = targetUrl.startsWith('/')
      return {
        id: banner.id,
        eyebrow: 'BỘ SƯU TẬP NỔI BẬT',
        title: banner.title,
        description: banner.subtitle || banner.description || 'Khám phá lựa chọn thời trang mới từ T-clothes.',
        image: banner.image_url,
        alt: banner.image_alt || banner.title,
        tone: 'managed',
        primaryLabel: 'Khám phá ngay',
        primaryHref: targetUrl,
        isInternalRoute,
        onPrimaryClick: isHashCategory ? (event) => onCategoryNavigate?.(event, targetUrl.slice(1)) : undefined,
      }
    }),
    [banners, onCategoryNavigate],
  )

  return <HeroSliderShowcase slides={normalizedBanners} ariaLabel="Banner cửa hàng" isManaged />
}

function ProductCard({ product, isFavorite, onFavorite, onPreview, canFavorite, revealIndex = 0 }) {
  const discount = product.originalPrice && product.originalPrice > product.price
    ? Math.round((1 - product.price / product.originalPrice) * 100)
    : null
  return (
    <article className="product-card reveal-card" style={computeStaggerStyle(revealIndex, 6)}>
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
        {product.productTypeName && <span className="product-card__type">{product.productTypeName}</span>}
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

function CategoryCarousel({
  category,
  items,
  favoriteIds,
  onFavorite,
  onPreview,
  canFavorite,
  isSearching,
  selectedFilter,
  onSelectFilter,
}) {
  const railRef = useRef(null)
  const subnavRef = useRef(null)
  const trayTimerRef = useRef(null)
  const [canGoLeft, setCanGoLeft] = useState(false)
  const [canGoRight, setCanGoRight] = useState(true)
  const [hoveredGroupId, setHoveredGroupId] = useState(null)
  const Icon = categoryIcon[category.icon] || categoryIcon[category.id] || Shirt

  const displayedItems = useMemo(
    () => (selectedFilter ? items.filter((product) => productMatchesCategoryFilter(product, selectedFilter.slug)) : items),
    [items, selectedFilter],
  )
  const sectionReveal = useRevealOnce({ threshold: 0.04, rootMargin: '0px 0px -20px 0px' })
  const railReveal = useRevealOnce({
    enabled: displayedItems.length > 0,
    threshold: 0.03,
    rootMargin: '0px 0px -20px 0px',
  })
  const hoveredGroup = useMemo(
    () => category.groups?.find((group) => group.id === hoveredGroupId) || null,
    [category.groups, hoveredGroupId],
  )

  const cancelTrayClose = () => {
    if (trayTimerRef.current) {
      window.clearTimeout(trayTimerRef.current)
      trayTimerRef.current = null
    }
  }
  const openTray = (groupId) => {
    cancelTrayClose()
    setHoveredGroupId(groupId)
  }
  const scheduleTrayClose = () => {
    cancelTrayClose()
    trayTimerRef.current = window.setTimeout(() => setHoveredGroupId(null), 150)
  }
  const closeTrayNow = () => {
    cancelTrayClose()
    setHoveredGroupId(null)
  }

  useEffect(() => () => cancelTrayClose(), [])

  useEffect(() => {
    if (!hoveredGroupId) return undefined
    const handleOutside = (event) => {
      if (subnavRef.current && !subnavRef.current.contains(event.target)) {
        closeTrayNow()
      }
    }
    document.addEventListener('pointerdown', handleOutside)
    return () => document.removeEventListener('pointerdown', handleOutside)
  }, [hoveredGroupId])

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
  }, [displayedItems.length])
  const scroll = (direction) => {
    const rail = railRef.current
    if (!rail) return
    rail.scrollBy({ left: direction * Math.max(rail.clientWidth * 0.78, 250), behavior: 'smooth' })
  }

  return (
    <section
      ref={sectionReveal.ref}
      className={`category-section ${sectionReveal.className}`}
      id={category.id}
      aria-labelledby={`heading-${category.id}`}
    >
      <div className="category-heading reveal-card" style={computeStaggerStyle(0)}>
        <div className="category-heading__main">
          <span className={`category-icon category-icon--${category.id}`}><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
          <div><h2 id={`heading-${category.id}`}>{category.title}</h2><p>{category.subtitle}</p></div>
        </div>
        <a
          className="text-link"
          href={`#${category.id}-products`}
          onClick={(event) => {
            event.preventDefault()
            if (selectedFilter) {
              onSelectFilter(category.id, null)
            } else {
              railRef.current?.scrollTo({ left: railRef.current.scrollWidth, behavior: 'smooth' })
            }
          }}
        >
          {selectedFilter ? 'Xem tất cả' : 'Xem tất cả'} <ArrowRight size={16} aria-hidden="true" />
        </a>
      </div>

      {category.groups?.length > 0 && (
        <div
          className="category-subnav"
          ref={subnavRef}
          onMouseLeave={scheduleTrayClose}
        >
          <div className="category-subnav__pills" role="group" aria-label={`Nhóm sản phẩm ${category.title}`}>
            <button
              type="button"
              style={computeStaggerStyle(1, 7)}
              className={`category-pill reveal-card reveal-card--pill ${!selectedFilter ? 'is-active' : ''}`}
              onMouseEnter={closeTrayNow}
              onClick={() => {
                closeTrayNow()
                onSelectFilter(category.id, null)
              }}
            >
              Tất cả
            </button>
            {category.groups.map((group, groupIndex) => {
              const isSelected = selectedFilter?.slug === group.slug
                || group.items.some((item) => item.slug === selectedFilter?.slug)
              const isHovered = hoveredGroupId === group.id
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-expanded={isHovered}
                  style={computeStaggerStyle(groupIndex + 2, 7)}
                  className={`category-pill reveal-card reveal-card--pill ${isSelected ? 'is-active' : ''} ${isHovered ? 'is-hovered' : ''}`}
                  onMouseEnter={() => openTray(group.id)}
                  onFocus={() => openTray(group.id)}
                  onClick={() => {
                    onSelectFilter(category.id, {
                      slug: group.slug,
                      title: group.title,
                      level: 2,
                    })
                    openTray(group.id)
                  }}
                >
                  <span>{group.title}</span>
                  <ChevronDown size={13} aria-hidden="true" />
                </button>
              )
            })}
          </div>

          {hoveredGroup && (
            <div
              className="category-subnav__tray"
              role="region"
              aria-label={`Loại sản phẩm thuộc ${hoveredGroup.title}`}
              onMouseEnter={cancelTrayClose}
            >
              <div className="category-subnav__tray-head">
                <span>{hoveredGroup.title} ({hoveredGroup.items.length} loại)</span>
                <button
                  type="button"
                  className="category-subnav__tray-all"
                  onClick={() => {
                    onSelectFilter(category.id, {
                      slug: hoveredGroup.slug,
                      title: hoveredGroup.title,
                      level: 2,
                    })
                    closeTrayNow()
                  }}
                >
                  Tất cả {hoveredGroup.title}
                </button>
              </div>
              <div className="category-subnav__items">
                {hoveredGroup.items.map((item) => {
                  const isItemSelected = selectedFilter?.slug === item.slug
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`category-type-chip ${isItemSelected ? 'is-active' : ''}`}
                      onClick={() => {
                        onSelectFilter(category.id, {
                          slug: item.slug,
                          title: item.title,
                          groupTitle: hoveredGroup.title,
                          level: 3,
                        })
                        closeTrayNow()
                      }}
                    >
                      {item.title}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {selectedFilter && (
            <div className="category-active-filter" role="status">
              <span>
                Đang lọc: <strong>{selectedFilter.groupTitle ? `${selectedFilter.groupTitle} › ` : ''}{selectedFilter.title}</strong> ({displayedItems.length} sản phẩm)
              </span>
              <button type="button" onClick={() => onSelectFilter(category.id, null)}>Bỏ lọc</button>
            </div>
          )}
        </div>
      )}

      <div ref={railReveal.ref} className={`carousel-shell ${railReveal.className}`}>
        <button className="carousel-arrow carousel-arrow--left" type="button" aria-label={`Cuộn ${category.title} sang trái`} disabled={!canGoLeft} onClick={() => scroll(-1)}><ChevronLeft aria-hidden="true" /></button>
        <div className="product-rail" ref={railRef} id={`${category.id}-products`} tabIndex={0} aria-label={`Sản phẩm ${category.title}, sắp xếp theo lượt bán giảm dần`} onScroll={updateButtons}>
          {displayedItems.length === 0
            ? (
              <div className="empty-state">
                <p>
                  {isSearching
                    ? 'Không tìm thấy sản phẩm phù hợp trong danh mục này.'
                    : selectedFilter
                      ? `Chưa có sản phẩm thuộc loại “${selectedFilter.title}”.`
                      : 'Danh mục hiện chưa có sản phẩm.'}
                </p>
                {selectedFilter && (
                  <button type="button" className="button button--outline" onClick={() => onSelectFilter(category.id, null)}>
                    Xem tất cả {category.title}
                  </button>
                )}
              </div>
            )
            : displayedItems.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                revealIndex={index}
                isFavorite={favoriteIds.has(product.id)}
                onFavorite={onFavorite}
                onPreview={onPreview}
                canFavorite={canFavorite}
              />
            ))}
        </div>
        <button className="carousel-arrow carousel-arrow--right" type="button" aria-label={`Cuộn ${category.title} sang phải`} disabled={!canGoRight} onClick={() => scroll(1)}><ChevronRight aria-hidden="true" /></button>
      </div>
    </section>
  )
}

function Footer({ isDemo, storeInfo, isAuthenticated, onHome }) {
  const footerReveal = useRevealOnce({ threshold: 0, rootMargin: '0px 0px 80px 0px' })
  const settings = storeInfo?.settings || {}
  const branches = storeInfo?.branches || []
  const contactAddress = String(settings.address_line || '').trim()
  const contactEmail = String(settings.contact_email || '').trim()
  const contactPhone = String(settings.contact_phone || '').trim()
  const announcement = String(settings.announcement || '').trim()
  const branchSummary = branches.map((branch) => branch.name).filter(Boolean).join(' · ')

  return (
    <footer ref={footerReveal.ref} className={`site-footer ${footerReveal.className}`}>
      <div className="footer-main page-container">
        <section className="footer-brand reveal-card" style={computeStaggerStyle(0)} aria-labelledby="footer-brand-title">
          <h2 id="footer-brand-title" className="sr-only">Thông tin thương hiệu</h2>
          <Logo onClick={onHome} />
          <p>T-clothes — thời trang dễ phối cho mọi thành viên trong gia đình. Khám phá những lựa chọn cho mỗi ngày.</p>
          <ul className="contact-list">
            {branches.length > 0 && (
              <li>
                <MapPin size={16} aria-hidden="true" />
                <Link to="/he-thong-cua-hang">Chi nhánh: {branchSummary}</Link>
              </li>
            )}
            {contactAddress && (
              <li>
                <MapPin size={16} aria-hidden="true" />
                <span>{contactAddress}</span>
              </li>
            )}
            {contactEmail && (
              <li>
                <Mail size={16} aria-hidden="true" />
                <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
              </li>
            )}
            {contactPhone && (
              <li>
                <Phone size={16} aria-hidden="true" />
                <a href={`tel:${contactPhone.replace(/\s+/g, '')}`}>{contactPhone}</a>
              </li>
            )}
            <li>
              <MessageCircle size={16} aria-hidden="true" />
              <Link to="/account/messages">Chat Hỗ trợ T-clothes trực tuyến</Link>
            </li>
          </ul>
          <div className="footer-brand-actions" aria-label="Kênh thông tin cửa hàng">
            <Link to="/he-thong-cua-hang" className="footer-channel-link">Hệ thống cửa hàng</Link>
            <Link to="/lien-he" className="footer-channel-link">Kênh liên hệ</Link>
          </div>
        </section>
        {FOOTER_GROUPS.map((group, index) => (
          <nav className="footer-links reveal-card" style={computeStaggerStyle(index + 1, 5)} key={group.key} aria-label={group.title}>
            <h2>{group.title}</h2>
            <ul>
              {group.links.map((item) => (
                <li key={item.path}>
                  <Link to={item.path}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <section className="footer-checkout reveal-card" style={computeStaggerStyle(FOOTER_GROUPS.length + 1, 5)} aria-labelledby="checkout-title">
          <h2 id="checkout-title">Thanh toán &amp; cập nhật</h2>
          <p className="payment-caption">Phương thức đang áp dụng cho đơn đặt hàng trực tuyến:</p>
          <div className="payment-list" aria-label="Phương thức thanh toán đang hỗ trợ">
            <Link to="/chinh-sach-thanh-toan" className="payment-logo payment-logo--cod">
              COD · Thanh toán khi nhận hàng
            </Link>
          </div>
          <div className="footer-updates-card">
            <h3>Tin cửa hàng &amp; tài khoản</h3>
            <p>
              {announcement || 'Xem thông báo chính thức từ cửa hàng, theo dõi đơn COD hoặc đăng ký tài khoản mua sắm.'}
            </p>
            <div className="footer-updates-actions">
              <Link className="button button--primary" to="/tin-tuc">Xem tin tức</Link>
              <Link className="button button--outline" to={isAuthenticated ? '/account/orders' : '/dang-ky'}>
                {isAuthenticated ? 'Đơn hàng của tôi' : 'Đăng ký tài khoản'}
              </Link>
            </div>
          </div>
        </section>
      </div>
      <div className="footer-bottom">
        <div className="page-container">
          <span>© {new Date().getFullYear()} T-clothes. Bảo lưu mọi quyền.</span>
          <nav className="footer-bottom-links" aria-label="Liên kết pháp lý">
            <Link to="/chinh-sach-bao-mat">Chính sách bảo mật</Link>
            <Link to="/dieu-khoan-su-dung">Điều khoản sử dụng</Link>
            <Link to="/chinh-sach-hoan-tien">Chính sách hoàn tiền</Link>
          </nav>
          {isDemo && <span className="footer-demo-label">Website bản xem trước · Dữ liệu minh họa</span>}
        </div>
      </div>
    </footer>
  )
}

function DrawerCategoryMenu({ categoryTree, onClose, onCategoryNavigate }) {
  const [expandedRootId, setExpandedRootId] = useState(categoryTree[0]?.id || null)
  const [expandedGroupId, setExpandedGroupId] = useState(categoryTree[0]?.groups?.[0]?.id || null)

  return (
    <div className="drawer-tree">
      {categoryTree.map((category) => {
        const rootOpen = expandedRootId === category.id
        return (
          <div className="drawer-branch" key={category.id}>
            <div className="drawer-branch__row">
              <a
                href={`#${category.id}`}
                className="drawer-branch__link"
                onClick={(event) => {
                  onClose()
                  onCategoryNavigate(event, category.id, null)
                }}
              >
                <span>{category.title}</span>
              </a>
              <button
                type="button"
                className="drawer-branch__toggle"
                aria-expanded={rootOpen}
                aria-label={`Mở nhóm ${category.title}`}
                onClick={() => {
                  setExpandedRootId(rootOpen ? null : category.id)
                  if (!rootOpen) setExpandedGroupId(category.groups?.[0]?.id || null)
                }}
              >
                <ChevronDown size={17} className={rootOpen ? 'is-rotated' : ''} aria-hidden="true" />
              </button>
            </div>
            {rootOpen && (
              <div className="drawer-groups">
                {category.groups.map((group) => {
                  const groupOpen = expandedGroupId === group.id
                  return (
                    <div className="drawer-group" key={group.id}>
                      <div className="drawer-group__row">
                        <button
                          type="button"
                          className="drawer-group__toggle"
                          aria-expanded={groupOpen}
                          onClick={() => setExpandedGroupId(groupOpen ? null : group.id)}
                        >
                          <span>{group.title}</span>
                          <small>{group.items.length}</small>
                          <ChevronDown size={15} className={groupOpen ? 'is-rotated' : ''} aria-hidden="true" />
                        </button>
                      </div>
                      {groupOpen && (
                        <div className="drawer-items">
                          <a
                            href={`#${category.id}`}
                            className="drawer-item drawer-item--all"
                            onClick={(event) => {
                              onClose()
                              onCategoryNavigate(event, category.id, { slug: group.slug, title: group.title, level: 2 })
                            }}
                          >
                            Tất cả {group.title}
                          </a>
                          {group.items.map((item) => (
                            <a
                              key={item.id}
                              href={`#${category.id}`}
                              className="drawer-item"
                              onClick={(event) => {
                                onClose()
                                onCategoryNavigate(event, category.id, {
                                  slug: item.slug,
                                  title: item.title,
                                  groupTitle: group.title,
                                  level: 3,
                                })
                              }}
                            >
                              {item.title}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function AppDialog({
  dialog,
  onClose,
  categoryTree,
  onCategoryNavigate,
  favoriteProducts,
  cartItems,
  cartError,
  addStatus,
  onCartQuantity,
  onAddToCart,
  onCheckout,
  onNavigateAuth,
  onAccountNavigate,
  onSignOut,
  isSigningOut = false,
  accountLabel,
  authRole = null,
  branchName = '',
  needsBranchAssignment = false,
  isAuthenticated,
  canCart,
  isDemo,
}) {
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
        {dialog?.type === 'menu' && (
          <nav className="drawer-nav" aria-label="Điều hướng nhanh">
            <DrawerCategoryMenu categoryTree={categoryTree} onClose={onClose} onCategoryNavigate={onCategoryNavigate} />
            <div className="drawer-auth-actions">
              {isAuthenticated ? (
                <>
                  {authRole && (
                    <RoleBadge
                      role={authRole}
                      branchName={branchName}
                      needsBranchAssignment={needsBranchAssignment}
                    />
                  )}
                  <button type="button" className="button button--primary" onClick={() => { onClose(); onAccountNavigate() }}>{accountLabel}</button>
                  <button type="button" className="button button--outline" onClick={() => void onSignOut()} disabled={isSigningOut}>
                    {isSigningOut ? 'Đang đăng xuất...' : 'Đăng xuất'}
                  </button>
                </>
              ) : (
                <><button type="button" className="button button--primary" onClick={() => { onClose(); onNavigateAuth('login') }}>Đăng nhập</button><button type="button" className="button button--outline" onClick={() => { onClose(); onNavigateAuth('register') }}>Đăng ký</button></>
              )}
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
      <div><span className="product-dialog__eyebrow">{product.isDemo ? 'Sản phẩm mẫu' : 'Sản phẩm T-clothes'}</span><h3>{product.name}</h3><div className="product-dialog__price"><strong>{formatPrice(price)}</strong>{discount && <del>{formatPrice(product.originalPrice)}</del>}</div>{product.categoryLabel && <p className="product-dialog__sku">Danh mục: {product.categoryLabel}</p>}{product.productCode && <p className="product-dialog__sku">Mã sản phẩm: {product.productCode}</p>}{product.isDemo && <p>Đã bán minh họa: {formatSold(product.soldCount)}</p>}{product.description && <p>{product.description}</p>}
        {variants.length > 1 && <label className="product-variant-select"><span>Chọn phân loại</span><select value={variantId} onChange={(event) => setVariantId(event.target.value)}>{variants.map((variant) => <option value={variant.id} key={variant.id}>{Object.entries(variant.attributes || {}).map(([key, value]) => `${key}: ${value}`).join(' · ') || variant.sku}</option>)}</select></label>}
        {variants.length === 1 && <p className="product-dialog__sku">SKU: {variants[0].sku}</p>}
        {product.isDemo && selectedVariant && <p>Tồn kho mẫu: {selectedVariant.quantity}</p>}
        <p className="dialog-disclaimer">{product.isDemo ? 'Thông tin và giá chỉ để minh họa.' : 'Tồn kho được kiểm tra lại khi đặt hàng.'}</p>
        {canCart && <div className="product-dialog__actions"><button className="button button--primary" type="button" disabled={!product.isDemo && !selectedVariant} onClick={() => onAddToCart(product, selectedVariant?.id || product.id)}><ShoppingBag size={16} /> Thêm vào giỏ</button>{addStatus && <span role="status">{addStatus}</span>}</div>}
      </div>
    </div>
  )
}

function postAuthPath(permissions, requestedPath) {
  return resolvePostAuthDestination({ next: requestedPath, permissions })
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
  const [requestedPath] = useState(() => new URLSearchParams(location.search).get('next') || readOAuthNextPath(currentTabId))
  useEffect(() => {
    if (auth.status !== 'loading') clearOAuthNextPath(currentTabId)
  }, [auth.status])
  if (auth.status === 'loading') return <AuthLoadingState />
  if (auth.status === 'authenticated') return <Navigate to={postAuthPath(auth.permissions, requestedPath)} replace />
  return <AuthPage mode="login" onBackHome={() => navigate('/')} />
}

function RouteTitle() {
  const location = useLocation()
  useEffect(() => {
    const path = location.pathname
    const footerPage = getFooterPageByPath(path)
    let title = 'T-clothes — Thời trang cho mọi khoảnh khắc'
    if (footerPage) title = `${footerPage.title} — T-clothes`
    else if (path === '/dang-ky' || path === '/register') title = 'Đăng ký — T-clothes'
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
  const location = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [favoriteIds, setFavoriteIds] = useState(() => new Set())
  const [favoriteError, setFavoriteError] = useState('')
  const [dialog, setDialog] = useState(null)
  const [catalogState, setCatalogState] = useState(() => !isSupabaseConfigured && import.meta.env.DEV ? 'demo' : isSupabaseConfigured ? 'loading' : 'unconfigured')
  const [catalogProducts, setCatalogProducts] = useState(() => !isSupabaseConfigured && import.meta.env.DEV ? productsByCategory : emptyProductsByCategory())
  const [categoryTree, setCategoryTree] = useState(() => defaultCategoryTree)
  const [selectedSubcategoryByRoot, setSelectedSubcategoryByRoot] = useState({})
  const [storefrontBanners, setStorefrontBanners] = useState([])
  const [storeInfo, setStoreInfo] = useState(() => ({
    state: isSupabaseConfigured ? 'loading' : 'ready',
    store: null,
    settings: { contact_email: '', contact_phone: '', address_line: '', announcement: '' },
    branches: [],
    banners: [],
  }))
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
  const isAuthenticated = auth.status === 'authenticated'
  const canManage = isAuthenticated && auth.hasPermission(PERMISSION.managementAccess)
  const canAccount = isAuthenticated && auth.hasPermission(PERMISSION.accountAccess)
  const accountLabel = canManage ? 'Quản lý' : canAccount ? 'Tài khoản' : 'Đăng nhập'
  const accountPath = canManage ? '/management' : canAccount ? '/account' : '/dang-nhap'

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    let active = true
    loadStorefrontCatalog()
      .then(({ store, productsByCategory: loadedProducts, categories: loadedCategories, banners = [] }) => {
        if (!active) return
        setStorefrontStoreId(store?.id || null)
        setCatalogProducts(loadedProducts)
        if (loadedCategories?.length) setCategoryTree(loadedCategories)
        setStorefrontBanners(banners)
        setCatalogState(Object.values(loadedProducts).some((items) => items.length > 0) ? 'ready' : 'empty')
      })
      .catch(() => {
        if (active) setCatalogState('error')
      })
    loadPublicStoreInfo()
      .then((info) => {
        if (!active) return
        setStoreInfo({
          state: 'ready',
          store: info.store,
          settings: info.settings,
          branches: info.branches,
          banners: info.banners,
        })
      })
      .catch(() => {
        if (active) setStoreInfo((current) => ({ ...current, state: 'error' }))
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
    if (!userId) {
      setAddStatus(null)
      setFavoriteError('')
      setCart({ cartId: null, items: [] })
    }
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

  const filteredByCategory = useMemo(() => Object.fromEntries(categoryTree.map((category) => [
    category.id,
    (catalogProducts[category.id] || []).filter((product) => `${product.name} ${category.title} ${product.groupName || ''} ${product.productTypeName || ''} ${product.productCode || ''}`.toLocaleLowerCase('vi').includes(submittedQuery.toLocaleLowerCase('vi'))),
  ])), [catalogProducts, categoryTree, submittedQuery])

  const navigateView = (view) => {
    setDialog(null)
    navigate(view === 'register' ? '/dang-ky' : '/dang-nhap')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
  const navigateAccount = () => {
    if (canManage || canAccount) navigate(accountPath)
    else navigate('/dang-nhap')
  }
  const handleStorefrontSignOut = async () => {
    setDialog(null)
    setFavoriteIds(new Set())
    setFavoriteError('')
    setAddStatus(null)
    await auth.signOut({ redirectTo: '/' })
  }
  const submitSearch = (event) => {
    event.preventDefault()
    const trimmed = query.trim()
    setSubmittedQuery(trimmed)
    if (location.pathname !== '/') {
      navigate('/')
      if (trimmed) {
        window.setTimeout(() => document.getElementById('women')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' })
      }
      return
    }
    if (trimmed) document.getElementById('women')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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
  const selectSubcategoryFilter = (rootId, filterNode = null) => {
    setSelectedSubcategoryByRoot((current) => {
      const next = { ...current }
      if (filterNode) next[rootId] = filterNode
      else delete next[rootId]
      return next
    })
  }
  const navigateCategory = (event, id, filterNode = null) => {
    event?.preventDefault()
    setSubmittedQuery('')
    setQuery('')
    selectSubcategoryFilter(id, filterNode)
    if (location.pathname !== '/') {
      navigate('/')
      window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
      return
    }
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
      <Header categoryTree={categoryTree} query={query} setQuery={setQuery} onSearch={submitSearch} favoriteCount={favoriteIds.size} cartCount={cartCount} onDialog={setDialog} onCategoryNavigate={navigateCategory} onNavigateAuth={navigateView} onAccountNavigate={navigateAccount} onHome={navigateHome} canFavorite={canFavorite} canCart={canCart} accountLabel={accountLabel} isAuthenticated={isAuthenticated} authRole={isAuthenticated ? auth.role : null} branchName={isAuthenticated ? auth.branchName : ''} needsBranchAssignment={isAuthenticated ? auth.needsBranchAssignment : false} />
      <Outlet context={{ query, setQuery, submittedQuery, setSubmittedQuery, categoryTree, filteredByCategory, selectedSubcategoryByRoot, selectSubcategoryFilter, favoriteIds, toggleFavorite, setDialog, navigateCategory, canFavorite, catalogState, demoCatalog, favoriteError, storefrontBanners, storeInfo }} />
      <Footer isDemo={demoCatalog} storeInfo={storeInfo} isAuthenticated={isAuthenticated} onHome={navigateHome} />
      <SupportChatWidget suppressed={Boolean(dialog)} />
      <AppDialog dialog={dialog} onClose={() => setDialog(null)} categoryTree={categoryTree} onCategoryNavigate={navigateCategory} favoriteProducts={favoriteProducts} cartItems={cart.items} cartError={cartError || (cartLoading ? 'Đang tải giỏ hàng...' : '')} addStatus={addStatus && dialog?.product?.id && addStatus.id === dialog.product.id ? addStatus.message : ''} onCartQuantity={handleCartQuantity} onAddToCart={handleAddToCart} onCheckout={handleCheckout} onNavigateAuth={navigateView} onAccountNavigate={navigateAccount} onSignOut={handleStorefrontSignOut} isSigningOut={auth.isSigningOut} accountLabel={accountLabel} authRole={isAuthenticated ? auth.role : null} branchName={isAuthenticated ? auth.branchName : ''} needsBranchAssignment={isAuthenticated ? auth.needsBranchAssignment : false} isAuthenticated={isAuthenticated} canCart={canCart} isDemo={demoCatalog} />
    </>
  )
}

function StorefrontHome() {
  const { query, setQuery, submittedQuery, setSubmittedQuery, categoryTree, filteredByCategory, selectedSubcategoryByRoot, selectSubcategoryFilter, favoriteIds, toggleFavorite, setDialog, navigateCategory, canFavorite, catalogState, demoCatalog, favoriteError, storefrontBanners } = useOutletContext()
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
        {categoryTree.map((category) => (
          <CategoryCarousel
            key={category.id}
            category={category}
            items={filteredByCategory[category.id] || []}
            favoriteIds={favoriteIds}
            onFavorite={toggleFavorite}
            onPreview={(product) => setDialog({ type: 'product', product })}
            canFavorite={canFavorite}
            isSearching={Boolean(submittedQuery)}
            selectedFilter={selectedSubcategoryByRoot[category.id] || null}
            onSelectFilter={selectSubcategoryFilter}
          />
        ))}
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
        <Route element={<ShopLayout />}>
          <Route index element={<StorefrontHome />} />
          {getAllFooterPages().map((page) => (
            <Route key={page.path} path={page.path.slice(1)} element={<FooterInfoPage page={page} />} />
          ))}
        </Route>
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
          <Route path="branches" element={<ProtectedRoute permission={PERMISSION.branchManage}><WorkspacePage /></ProtectedRoute>} />
          <Route path="pos" element={<ProtectedRoute permission={PERMISSION.posTransactionCreate}><WorkspacePage /></ProtectedRoute>} />
          <Route path="approvals" element={<ProtectedRoute permission={PERMISSION.approvalView}><WorkspacePage /></ProtectedRoute>} />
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
