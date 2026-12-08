import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, AlertTriangle, Check, LoaderCircle, RotateCcw, Store, WandSparkles, X } from 'lucide-react'
import { fetchShopImagePresets, processProductImageApi } from '../../services/imageProcessingService'
import {
  DEFAULT_BACKGROUND_PRESETS,
  DEFAULT_LOGO_POSITIONS,
  DEFAULT_PROCESSING_OPTIONS,
  dataUrlToFile,
  inspectBrowserImageFile,
  resolveFrontendShopConfig,
} from '../../utils/imageAnalysis'
import { ImageBeforeAfterPreview } from './ImageBeforeAfterPreview'
import { ImageProcessingControls } from './ImageProcessingControls'
import './imageStudio.css'

/**
 * Reusable modal for previewing original vs backend-processed product images.
 * Supports multi-shop branding, blur warning, loading & error recovery,
 * and clean confirmation callbacks without coupling to product form internals.
 */
export function ProductImageProcessorModal({
  isOpen,
  file,
  shopId = 'tclothes',
  shopConfig,
  accessToken = '',
  onSaveProcessed,
  onUseOriginal,
  onClose,
}) {
  const dialogRef = useRef(null)
  const abortRef = useRef(null)

  const resolvedShop = useMemo(
    () => resolveFrontendShopConfig(shopId, shopConfig),
    [shopId, shopConfig],
  )

  const [presetMeta, setPresetMeta] = useState({
    shop: resolvedShop,
    backgroundPresets: DEFAULT_BACKGROUND_PRESETS,
    logoPositions: DEFAULT_LOGO_POSITIONS,
  })
  const [options, setOptions] = useState(() => ({
    ...DEFAULT_PROCESSING_OPTIONS,
    backgroundStyle: resolvedShop.defaultBackgroundPreset || 'white',
    logoPosition: resolvedShop.defaultLogoPosition || 'bottom-right',
  }))

  const [originalPreview, setOriginalPreview] = useState({
    dataUrl: '',
    width: 0,
    height: 0,
    sizeBytes: 0,
    blurAnalysis: null,
    warning: null,
  })
  const [processedResult, setProcessedResult] = useState(null)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState('')

  // Sync native <dialog> visibility cleanly
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (isOpen && !dialog.open) {
      dialog.showModal()
    } else if (!isOpen && dialog.open) {
      dialog.close()
    }
  }, [isOpen])

  // Load shop presets from backend (with immediate local fallback) when shop changes
  useEffect(() => {
    if (!isOpen) return undefined
    const controller = new AbortController()
    void fetchShopImagePresets({
      shopId: resolvedShop.shopId,
      shopConfig: resolvedShop,
      signal: controller.signal,
    }).then((meta) => {
      if (!controller.signal.aborted) {
        setPresetMeta(meta)
      }
    })
    return () => controller.abort()
  }, [isOpen, resolvedShop])

  // Inspect uploaded file locally on open for instant preview + immediate blur warning
  useEffect(() => {
    if (!isOpen || !file) return undefined
    let active = true
    setProcessedResult(null)
    setError('')
    setProcessing(false)

    void inspectBrowserImageFile(file)
      .then((info) => {
        if (!active) return
        setOriginalPreview(info)
      })
      .catch((readErr) => {
        if (!active) return
        setError(readErr?.message || 'Không thể đọc tệp ảnh vừa tải lên.')
      })

    return () => {
      active = false
      abortRef.current?.abort()
    }
  }, [isOpen, file])

  const activeWarnings = useMemo(() => {
    const list = []
    if (processedResult?.warnings?.length) {
      list.push(...processedResult.warnings)
    } else if (originalPreview.warning) {
      list.push(originalPreview.warning)
    }
    return [...new Set(list)]
  }, [originalPreview.warning, processedResult])

  const hasAnyOptionSelected = Boolean(
    options.sharpen || options.removeBackground || options.replaceBackground || options.addLogo,
  )

  const handleProcessImage = async () => {
    if (!file) return
    if (!hasAnyOptionSelected) {
      setError('Hãy bật ít nhất một tùy chọn xử lý (Làm nét, Xóa nền, Tạo nền mới hoặc Logo).')
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setProcessing(true)
    setError('')
    try {
      const response = await processProductImageApi({
        file,
        shopId: presetMeta.shop.shopId || resolvedShop.shopId,
        shopConfig: presetMeta.shop || resolvedShop,
        options,
        accessToken,
        signal: controller.signal,
      })
      setProcessedResult(response)
    } catch (err) {
      if (err?.name === 'AbortError') return
      setError(err?.message || 'Xử lý ảnh thất bại. Bạn có thể thử lại hoặc chọn dùng ảnh gốc.')
    } finally {
      setProcessing(false)
    }
  }

  const handleSaveProcessed = () => {
    if (!processedResult?.imageDataUrl || processing) return
    try {
      const outputFile = dataUrlToFile(
        processedResult.imageDataUrl,
        file?.name || 'product-studio',
        processedResult.mimeType,
      )
      onSaveProcessed?.({
        file: outputFile,
        dataUrl: processedResult.imageDataUrl,
        mimeType: processedResult.mimeType,
        width: processedResult.width,
        height: processedResult.height,
        source: 'processed',
        appliedSteps: processedResult.appliedSteps || [],
        warnings: processedResult.warnings || [],
        blurAnalysis: processedResult.blurAnalysis,
        shop: processedResult.shop || presetMeta.shop,
      })
    } catch (err) {
      setError(err?.message || 'Không thể lưu ảnh sau xử lý.')
    }
  }

  const handleUseOriginal = () => {
    if (!file || processing) return
    onUseOriginal?.({
      file,
      dataUrl: originalPreview.dataUrl,
      mimeType: file.type || 'image/jpeg',
      width: originalPreview.width,
      height: originalPreview.height,
      source: 'original',
      appliedSteps: [],
      warnings: originalPreview.warning ? [originalPreview.warning] : [],
      blurAnalysis: originalPreview.blurAnalysis,
      shop: presetMeta.shop,
    })
  }

  const handleDialogCancel = (event) => {
    event.preventDefault()
    if (processing) return
    abortRef.current?.abort()
    onClose?.()
  }

  const transparencyExpected = Boolean(
    processedResult &&
      processedResult.appliedSteps?.includes('remove-background') &&
      !processedResult.backgroundPreset,
  )

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog studio-modal"
      aria-labelledby="studio-modal-title"
      onCancel={handleDialogCancel}
    >
      <header className="studio-modal__header">
        <div className="studio-modal__title-wrap">
          <div className="studio-modal__shop-chip">
            <Store size={14} aria-hidden="true" />
            <span>{presetMeta.shop.shopName}</span>
            <small>Logo: {presetMeta.shop.logoText}</small>
          </div>
          <h2 id="studio-modal-title">Xử lý ảnh sản phẩm</h2>
          {file?.name && <p className="studio-modal__filename">{file.name}</p>}
        </div>
        <button
          type="button"
          className="close-button"
          aria-label="Đóng hộp thoại xử lý ảnh"
          onClick={() => {
            if (!processing) {
              abortRef.current?.abort()
              onClose?.()
            }
          }}
          disabled={processing}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="studio-modal__body">
        {activeWarnings.length > 0 && (
          <div className="studio-alert studio-alert--warning" role="status">
            <AlertTriangle size={18} aria-hidden="true" />
            <div>
              <strong>Cảnh báo chất lượng ảnh đầu vào</strong>
              <p>{activeWarnings.join(' ')}</p>
            </div>
          </div>
        )}

        {error && (
          <div className="studio-alert studio-alert--error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <div>
              <strong>Không thể hoàn tất xử lý ảnh</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        <div className="studio-workspace">
          <ImageBeforeAfterPreview
            originalUrl={originalPreview.dataUrl}
            originalMeta={originalPreview}
            processedResult={processedResult}
            processing={processing}
            error={error}
            hasTransparency={transparencyExpected}
          />

          <ImageProcessingControls
            options={options}
            onChange={setOptions}
            backgroundPresets={presetMeta.backgroundPresets}
            logoPositions={presetMeta.logoPositions}
            shopConfig={presetMeta.shop}
            disabled={processing}
          />
        </div>
      </div>

      <footer className="studio-modal__footer">
        <button
          type="button"
          className="button button--outline"
          onClick={handleUseOriginal}
          disabled={!file || processing}
        >
          <RotateCcw size={16} aria-hidden="true" /> Dùng ảnh gốc
        </button>

        <div className="studio-modal__primary-actions">
          <button
            type="button"
            className="button button--outline studio-btn-process"
            onClick={handleProcessImage}
            disabled={!file || processing}
          >
            {processing ? (
              <>
                <LoaderCircle size={16} className="spin" aria-hidden="true" /> Đang xử lý...
              </>
            ) : (
              <>
                <WandSparkles size={16} aria-hidden="true" /> Xử lý ảnh
              </>
            )}
          </button>

          <button
            type="button"
            className="button button--primary"
            onClick={handleSaveProcessed}
            disabled={!processedResult?.imageDataUrl || processing}
          >
            <Check size={16} aria-hidden="true" /> Lưu ảnh
          </button>
        </div>
      </footer>
    </dialog>
  )
}
