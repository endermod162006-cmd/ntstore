import { useState } from 'react'
import { AlertCircle, Columns2, Image as ImageIcon, LoaderCircle, SlidersHorizontal, Sparkles } from 'lucide-react'
import { formatFileSize } from '../../utils/imageAnalysis'

/**
 * Dual preview comparing original uploaded photo vs backend-processed product image,
 * with an optional split-slider view after processing completes.
 */
export function ImageBeforeAfterPreview({
  originalUrl,
  originalMeta,
  processedResult,
  processing,
  error,
  hasTransparency = false,
}) {
  const [compareMode, setCompareMode] = useState('side-by-side')
  const [splitPercent, setSplitPercent] = useState(50)

  const hasProcessed = Boolean(processedResult?.imageDataUrl)

  return (
    <div className="studio-preview">
      <div className="studio-preview__bar">
        <span className="studio-preview__heading">Xem trước Trước / Sau</span>
        {hasProcessed && (
          <div className="studio-view-switch" role="group" aria-label="Chế độ xem đối chiếu ảnh">
            <button
              type="button"
              className={`studio-view-btn ${compareMode === 'side-by-side' ? 'is-active' : ''}`}
              onClick={() => setCompareMode('side-by-side')}
            >
              <Columns2 size={14} aria-hidden="true" /> Song song
            </button>
            <button
              type="button"
              className={`studio-view-btn ${compareMode === 'split' ? 'is-active' : ''}`}
              onClick={() => setCompareMode('split')}
            >
              <SlidersHorizontal size={14} aria-hidden="true" /> Kéo so sánh
            </button>
          </div>
        )}
      </div>

      {compareMode === 'split' && hasProcessed ? (
        <div className="studio-split-card">
          <div className={`studio-split-stage ${hasTransparency ? 'is-checkerboard' : ''}`}>
            <img
              src={originalUrl}
              alt="Ảnh gốc trước khi xử lý"
              className="studio-split-img studio-split-img--base"
            />
            <div
              className="studio-split-overlay"
              style={{ clipPath: `inset(0 0 0 ${splitPercent}%)` }}
            >
              <img
                src={processedResult.imageDataUrl}
                alt="Ảnh sản phẩm sau xử lý"
                className="studio-split-img"
              />
            </div>
            <div className="studio-split-divider" style={{ left: `${splitPercent}%` }} aria-hidden="true">
              <span className="studio-split-handle" />
            </div>
            <span className="studio-corner-badge is-left">Ảnh gốc</span>
            <span className="studio-corner-badge is-right">Sau xử lý</span>
          </div>
          <label className="studio-split-slider">
            <span className="sr-only">Kéo để đối chiếu ảnh gốc và ảnh sau xử lý</span>
            <input
              type="range"
              min="5"
              max="95"
              value={splitPercent}
              onChange={(event) => setSplitPercent(Number(event.target.value))}
            />
          </label>
        </div>
      ) : (
        <div className="studio-compare-grid">
          <figure className="studio-pane">
            <figcaption className="studio-pane__header">
              <span className="studio-badge">Ảnh gốc</span>
              {originalMeta?.width > 0 && (
                <small>
                  {originalMeta.width}×{originalMeta.height}px · {formatFileSize(originalMeta.sizeBytes)}
                </small>
              )}
            </figcaption>
            <div className="studio-frame">
              {originalUrl ? (
                <img src={originalUrl} alt="Ảnh gốc sản phẩm" />
              ) : (
                <div className="studio-empty">
                  <ImageIcon size={24} aria-hidden="true" />
                  <span>Chưa có ảnh</span>
                </div>
              )}
            </div>
          </figure>

          <figure className="studio-pane">
            <figcaption className="studio-pane__header">
              <span className={`studio-badge ${hasProcessed ? 'is-accent' : ''}`}>
                Ảnh sau xử lý
              </span>
              {hasProcessed && (
                <small>
                  {processedResult.width}×{processedResult.height}px · {processedResult.processingMs} ms
                </small>
              )}
            </figcaption>
            <div className={`studio-frame ${hasProcessed && hasTransparency ? 'is-checkerboard' : ''}`}>
              {hasProcessed ? (
                <img src={processedResult.imageDataUrl} alt="Ảnh sản phẩm sau khi xử lý" />
              ) : (
                <div className="studio-empty">
                  <Sparkles size={24} aria-hidden="true" />
                  <span>Chọn tùy chọn bên phải rồi nhấn “Xử lý ảnh” để xem kết quả</span>
                </div>
              )}

              {processing && (
                <div className="studio-loading-overlay" role="status" aria-live="polite">
                  <LoaderCircle size={26} className="spin" aria-hidden="true" />
                  <span>Đang xử lý ảnh...</span>
                </div>
              )}

              {!processing && error && !hasProcessed && (
                <div className="studio-error-overlay" role="alert">
                  <AlertCircle size={22} aria-hidden="true" />
                  <span>Chưa tạo được bản xử lý</span>
                </div>
              )}
            </div>
          </figure>
        </div>
      )}

      {hasProcessed && Array.isArray(processedResult.appliedSteps) && processedResult.appliedSteps.length > 0 && (
        <div className="studio-applied-bar" aria-label="Các bước đã áp dụng">
          {processedResult.appliedSteps.map((step) => (
            <span className="studio-step-pill" key={step}>
              {formatAppliedStepLabel(step, processedResult.shop?.logoText)}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function formatAppliedStepLabel(step, logoText = 'Tclothes') {
  if (step === 'sharpen') return 'Đã làm nét'
  if (step === 'remove-background') return 'Đã xóa nền'
  if (step === 'background:white') return 'Nền: Trắng'
  if (step === 'background:light-gray') return 'Nền: Xám nhạt'
  if (step === 'background:beige') return 'Nền: Be'
  if (step === 'background:minimal-studio') return 'Nền: Studio tối giản'
  if (step.startsWith('logo:')) {
    const pos = step.slice(5)
    const labelMap = {
      'top-left': 'Trên trái',
      'top-right': 'Trên phải',
      'bottom-left': 'Dưới trái',
      'bottom-right': 'Dưới phải',
    }
    return `Logo ${logoText || 'Tclothes'} (${labelMap[pos] || pos})`
  }
  return step
}
