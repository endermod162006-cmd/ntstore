import { useEffect } from 'react'
import { Link, useOutletContext } from 'react-router'
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Newspaper,
  Phone,
} from 'lucide-react'
import { FOOTER_PAGES } from '../data/footerPages'

function BranchDirectorySection({ branches, settings, infoState }) {
  if (infoState === 'loading') {
    return <p className="info-state-note" role="status">Đang tải thông tin chi nhánh từ hệ thống...</p>
  }
  if (infoState === 'error') {
    return <p className="info-state-note is-error" role="alert">Không tải được dữ liệu chi nhánh từ Supabase. Vui lòng thử tải lại trang.</p>
  }
  if (!branches.length) {
    return (
      <div className="info-empty-box">
        <p>Hiện chưa có chi nhánh nào được kích hoạt công khai trong cơ sở dữ liệu.</p>
      </div>
    )
  }

  return (
    <section className="info-dynamic-block" aria-labelledby="branch-list-heading">
      <h2 id="branch-list-heading">Danh sách chi nhánh đang hoạt động</h2>
      <div className="info-branch-grid">
        {branches.map((branch) => {
          const cleanAddress = String(branch.address || '').trim()
          const cleanPhone = String(branch.phone || '').trim()
          const addressDisplay = cleanAddress && cleanAddress !== branch.name
            ? cleanAddress
            : cleanAddress
              ? `${cleanAddress} (chưa cấu hình số nhà cụ thể)`
              : 'Chưa cấu hình địa chỉ chi tiết'
          return (
            <article className="info-branch-card" key={branch.id}>
              <header>
                <span className="info-branch-card__badge">{branch.code}</span>
                {branch.is_default_online && (
                  <span className="info-branch-card__tag">Mặc định đơn online</span>
                )}
              </header>
              <h3>Chi nhánh {branch.name}</h3>
              <ul>
                <li>
                  <MapPin size={15} aria-hidden="true" />
                  <span>{addressDisplay}</span>
                </li>
                {cleanPhone ? (
                  <li>
                    <Phone size={15} aria-hidden="true" />
                    <a href={`tel:${cleanPhone.replace(/\s+/g, '')}`}>{cleanPhone}</a>
                  </li>
                ) : (
                  <li>
                    <MessageCircle size={15} aria-hidden="true" />
                    <span>Hỗ trợ qua Chat trực tuyến (chưa cấu hình số điện thoại riêng)</span>
                  </li>
                )}
              </ul>
            </article>
          )
        })}
      </div>

      {(settings.address_line || settings.contact_email || settings.contact_phone) && (
        <div className="info-contact-card">
          <h3>Thông tin liên hệ chung của cửa hàng</h3>
          <ul>
            {settings.address_line && (
              <li><MapPin size={15} aria-hidden="true" /><span>{settings.address_line}</span></li>
            )}
            {settings.contact_email && (
              <li><Mail size={15} aria-hidden="true" /><span>{settings.contact_email}</span></li>
            )}
            {settings.contact_phone && (
              <li><Phone size={15} aria-hidden="true" /><span>{settings.contact_phone}</span></li>
            )}
          </ul>
        </div>
      )}
    </section>
  )
}

function ContactDirectorySection({ branches, settings, infoState }) {
  const hasDirectContact = Boolean(
    String(settings.contact_email || '').trim() ||
    String(settings.contact_phone || '').trim() ||
    String(settings.address_line || '').trim(),
  )

  return (
    <section className="info-dynamic-block" aria-labelledby="contact-channels-heading">
      <h2 id="contact-channels-heading">Kênh liên hệ đã xác minh</h2>
      {infoState === 'loading' ? (
        <p className="info-state-note" role="status">Đang kiểm tra cài đặt liên hệ cửa hàng...</p>
      ) : (
        <div className="info-contact-grid">
          <article className="info-branch-card">
            <header><span className="info-branch-card__tag">Đang hoạt động</span></header>
            <h3>Chat Hỗ trợ T-clothes</h3>
            <p>Kênh trao đổi trực tiếp theo thời gian thực với chi nhánh Hà Nội, TP. Hồ Chí Minh hoặc điều phối viên của cửa hàng.</p>
            <Link className="button button--primary" to="/account/messages">
              <MessageCircle size={16} aria-hidden="true" />
              <span>Mở Chat Hỗ trợ</span>
            </Link>
          </article>

          <article className="info-branch-card">
            <header><span className="info-branch-card__badge">STORE SETTINGS</span></header>
            <h3>Thông tin từ cấu hình cửa hàng</h3>
            {hasDirectContact ? (
              <ul>
                {settings.address_line && (
                  <li><MapPin size={15} aria-hidden="true" /><span>{settings.address_line}</span></li>
                )}
                {settings.contact_email && (
                  <li>
                    <Mail size={15} aria-hidden="true" />
                    <a href={`mailto:${settings.contact_email}`}>{settings.contact_email}</a>
                  </li>
                )}
                {settings.contact_phone && (
                  <li>
                    <Phone size={15} aria-hidden="true" />
                    <a href={`tel:${settings.contact_phone.replace(/\s+/g, '')}`}>{settings.contact_phone}</a>
                  </li>
                )}
              </ul>
            ) : (
              <p>
                Chủ cửa hàng chưa nhập email hỗ trợ, số điện thoại hoặc địa chỉ cụ thể trong Cài đặt cửa hàng (`/management/settings`). Vui lòng dùng Chat Hỗ trợ T-clothes để liên hệ trực tiếp.
              </p>
            )}
            {branches.length > 0 && (
              <p className="info-muted-sub">
                Chi nhánh đang hoạt động: {branches.map((b) => b.name).join(', ')}.
              </p>
            )}
          </article>
        </div>
      )}
    </section>
  )
}

function StoreNewsSection({ banners, settings, infoState }) {
  const announcement = String(settings?.announcement || '').trim()

  if (infoState === 'loading') {
    return <p className="info-state-note" role="status">Đang tải bản tin từ cửa hàng...</p>
  }

  return (
    <section className="info-dynamic-block" aria-labelledby="news-live-heading">
      <h2 id="news-live-heading">Thông báo và chương trình hiện có</h2>
      {announcement && (
        <div className="info-announcement-banner">
          <Newspaper size={18} aria-hidden="true" />
          <div>
            <strong>Thông báo cửa hàng</strong>
            <p>{announcement}</p>
          </div>
        </div>
      )}

      {banners.length > 0 ? (
        <div className="info-news-grid">
          {banners.map((banner) => (
            <article className="info-news-card" key={banner.id}>
              {banner.image_url && (
                <img src={banner.image_url} alt={banner.image_alt || banner.title} loading="lazy" />
              )}
              <div className="info-news-card__body">
                <h3>{banner.title}</h3>
                {banner.target_url && banner.target_url.startsWith('/') ? (
                  <Link className="text-link" to={banner.target_url}>
                    Xem chi tiết <ChevronRight size={14} aria-hidden="true" />
                  </Link>
                ) : banner.target_url ? (
                  <a className="text-link" href={banner.target_url} target="_blank" rel="noopener noreferrer">
                    Mở liên kết <ExternalLink size={14} aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : !announcement ? (
        <div className="info-empty-box">
          <Newspaper size={22} aria-hidden="true" />
          <p>Hiện chưa có bản tin hoặc thông báo mới nào được Chủ cửa hàng công bố.</p>
        </div>
      ) : null}
    </section>
  )
}

/**
 * Shared accessible, mobile-friendly documentation & policy layout for all T-clothes footer pages.
 */
export default function FooterInfoPage({ page }) {
  const outlet = useOutletContext() || {}
  const storeInfo = outlet.storeInfo || {
    state: 'idle',
    settings: { contact_email: '', contact_phone: '', address_line: '', announcement: '' },
    branches: [],
    banners: outlet.storefrontBanners || [],
  }

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [page.path])

  const relatedPages = (page.relatedPaths || [])
    .map((path) => FOOTER_PAGES[path])
    .filter(Boolean)
  const hasToc = (page.sections?.length || 0) > 1

  return (
    <main id="main-content" className="info-page page-container">
      <nav className="info-breadcrumb" aria-label="Đường dẫn trang">
        <Link to="/">Trang chủ</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span>{page.groupTitle}</span>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page">{page.title}</span>
      </nav>

      <header className="info-hero">
        <div className="info-hero__top">
          <Link to="/" className="info-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Quay lại cửa hàng</span>
          </Link>
          <span className="info-kicker">{page.groupTitle}</span>
        </div>
        <h1>{page.title}</h1>
        <p className="info-hero__desc">{page.description}</p>
        {page.quickActions?.length > 0 && (
          <div className="info-hero__actions">
            {page.quickActions.map((action) => (
              <Link
                key={action.label}
                to={action.to}
                className={`button ${action.primary ? 'button--primary' : 'button--outline'}`}
              >
                {action.label}
              </Link>
            ))}
          </div>
        )}
      </header>

      <div className={`info-layout${hasToc ? '' : ' info-layout--single'}`}>
        {hasToc && (
          <aside className="info-toc" aria-label="Mục lục trang">
            <h2>Mục lục nhanh</h2>
            <ol>
              {page.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.heading}</a>
                </li>
              ))}
            </ol>
          </aside>
        )}

        <div className="info-article">
          {page.dynamicType === 'branches' && (
            <BranchDirectorySection
              branches={storeInfo.branches}
              settings={storeInfo.settings}
              infoState={storeInfo.state}
            />
          )}
          {page.dynamicType === 'contact' && (
            <ContactDirectorySection
              branches={storeInfo.branches}
              settings={storeInfo.settings}
              infoState={storeInfo.state}
            />
          )}
          {page.dynamicType === 'news' && (
            <StoreNewsSection
              banners={outlet.storefrontBanners || storeInfo.banners || []}
              settings={storeInfo.settings}
              infoState={storeInfo.state}
            />
          )}

          {page.sections?.map((section) => (
            <section className="info-section" id={section.id} key={section.id}>
              <h2>{section.heading}</h2>

              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}

              {section.bullets && (
                <ul className="info-bullet-list">
                  {section.bullets.map((item) => (
                    <li key={item}>
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}

              {section.steps && (
                <ol className="info-steps">
                  {section.steps.map((step) => (
                    <li key={step.title}>
                      <strong>{step.title}</strong>
                      <p>{step.detail}</p>
                    </li>
                  ))}
                </ol>
              )}

              {section.comparisonRows && (
                <div className="info-table-wrap">
                  <table className="info-table">
                    <thead>
                      <tr>
                        <th scope="col">Chính sách</th>
                        <th scope="col">Phạm vi áp dụng</th>
                        <th scope="col">Cách thực hiện tại T-clothes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {section.comparisonRows.map((row) => (
                        <tr key={row.label}>
                          <td><strong>{row.label}</strong></td>
                          <td>{row.scope}</td>
                          <td>{row.action}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {section.faqs && (
                <div className="info-faq-list">
                  {section.faqs.map((faq) => (
                    <article className="info-faq-item" key={faq.q}>
                      <h3>{faq.q}</h3>
                      <p>{faq.a}</p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ))}

          {relatedPages.length > 0 && (
            <section className="info-related" aria-labelledby="related-pages-heading">
              <div className="info-related__head">
                <Building2 size={17} aria-hidden="true" />
                <h2 id="related-pages-heading">Trang &amp; chính sách liên quan</h2>
              </div>
              <div className="info-related__grid">
                {relatedPages.map((rel) => (
                  <Link className="info-related__card" to={rel.path} key={rel.path}>
                    <span>{rel.groupTitle}</span>
                    <strong>{rel.title}</strong>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  )
}
