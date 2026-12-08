import { useId, useRef, useState } from 'react'
import { AlertCircle, ImagePlus, Sparkles, Trash2, UploadCloud, WandSparkles } from 'lucide-react'
import { formatFileSize, validateProductImageFile } from '../../utils/imageAnalysis'
import { ProductImageProcessorModal } from './ProductImageProcessorModal'

/**
 * Reusable product image uploader field.
 * Automatically launches ProductImageProcessorModal upon file selection/drop
 * and emits either processed or original image payload without breaking form flows.
 */
export function ProductImageUploadField({
  value,
  onChange,
  existingImages = [],
  onRemoveExisting,
  shopId = 'tclothes',
  shopConfig,
  accessToken = '',
  disabled = false,
  label = 'Ảnh sản phẩm',
  hint = 'Hỗ trợ JPG, PNG, WebP (tối đa 12 MB). Khi chọn ảnh, studio sẽ tự động mở để xem trước trước/sau.',
}) {
  const inputId = useId()
  const fileInputRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalFile, setModalFile] = useState(null)
  const [selectionError, setSelectionError] = useState('')

  const handleSelectedFile = (file) => {
    if (!file || disabled) return
    const validationError = validateProductImageFile(file)
    if (validationError) {
      setSelectionError(validationError)
      return
    }
    setSelectionError('')
    setModalFile(file)
    setModalOpen(true)
  }

  const handleInputChange = (event) => {
    const picked = event.target.files?.[0] || null
    // Clear input value so choosing the exact same file again triggers onChange
    event.target.value = ''
    handleSelectedFile(picked)
  }

  const handleDrop = (event) => {
    event.preventDefault()
    setDragOver(false)
    if (disabled) return
    const dropped = event.dataTransfer?.files?.[0] || null
    handleSelectedFile(dropped)
  }

  const handleConfirm = (result) => {
    setModalOpen(false)
    setSelectionError('')
    onChange?.({
      ...result,
      originalFile: modalFile,
    })
  }

  const reopenModal = () => {
    const fileToOpen = value?.originalFile || value?.file || modalFile
    if (!fileToOpen) return
    setModalFile(fileToOpen)
    setModalOpen(true)
  }

  return (
    <div className="commerce-form-wide studio-upload-field">
      <div className="studio-upload-field__header">
        <label htmlFor={inputId} className="field__label">
          {label}
        </label>
        <small>{hint}</small>
      </div>

      <div
        className={`studio-dropzone ${dragOver ? 'is-drag-over' : ''} ${disabled ? 'is-disabled' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          if (!disabled) setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={handleInputChange}
          disabled={disabled}
        />

        {value?.dataUrl ? (
          <div className="studio-selected-card">
            <img
              src={value.dataUrl}
              alt="Ảnh sản phẩm đã chọn"
              className="studio-selected-card__thumb"
            />
            <div className="studio-selected-card__info">
              <div className="studio-selected-card__badges">
                <span className={`studio-badge ${value.source === 'processed' ? 'is-accent' : ''}`}>
                  {value.source === 'processed' ? 'Đã xử lý Studio' : 'Ảnh gốc'}
                </span>
                {value.width > 0 && (
                  <small>
                    {value.width}×{value.height}px · {formatFileSize(value.file?.size || 0)}
                  </small>
                )}
              </div>
              <strong>{value.file?.name || 'Ảnh sản phẩm'}</strong>
              <p>Ảnh sẽ được tải lên khi bạn bấm Lưu sản phẩm.</p>
              <div className="studio-selected-card__actions">
                <button
                  type="button"
                  className="button button--outline"
                  onClick={reopenModal}
                  disabled={disabled}
                >
                  <WandSparkles size={14} aria-hidden="true" /> Xử lý lại ảnh
                </button>
                <button
                  type="button"
                  className="button button--outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={disabled}
                >
                  <ImagePlus size={14} aria-hidden="true" /> Đổi ảnh khác
                </button>
                <button
                  type="button"
                  className="commerce-icon-button"
                  aria-label="Xóa ảnh đang chọn"
                  onClick={() => {
                    setModalFile(null)
                    onChange?.(null)
                  }}
                  disabled={disabled}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="studio-dropzone__prompt">
            <span className="studio-dropzone__icon" aria-hidden="true">
              <UploadCloud size={22} />
            </span>
            <div>
              <strong>Kéo thả ảnh sản phẩm vào đây hoặc chọn từ máy</strong>
              <span>Hỗ trợ làm nét, xóa nền, tạo nền studio và đóng dấu {shopConfig?.logoText || 'Tclothes'}</span>
            </div>
            <button
              type="button"
              className="button button--outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled}
            >
              <Sparkles size={15} aria-hidden="true" /> Tải ảnh &amp; mở Studio
            </button>
          </div>
        )}
      </div>

      {selectionError && (
        <p className="studio-inline-error" role="alert">
          <AlertCircle size={15} aria-hidden="true" /> {selectionError}
        </p>
      )}

      {existingImages.length > 0 && (
        <div className="studio-existing-gallery" aria-label="Ảnh hiện có của sản phẩm">
          <span>Ảnh đã lưu ({existingImages.length}):</span>
          <div className="studio-existing-grid">
            {existingImages.map((img) => (
              <div className="studio-existing-item" key={img.id || img.storage_path}>
                <img src={img.url} alt={img.alt_text || 'Ảnh sản phẩm đã lưu'} />
                {onRemoveExisting && (
                  <button
                    type="button"
                    className="studio-existing-remove"
                    aria-label="Xóa ảnh đã lưu"
                    onClick={() => onRemoveExisting(img)}
                    disabled={disabled}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <ProductImageProcessorModal
        isOpen={modalOpen}
        file={modalFile}
        shopId={shopId}
        shopConfig={shopConfig}
        accessToken={accessToken}
        onSaveProcessed={handleConfirm}
        onUseOriginal={handleConfirm}
        onClose={() => setModalOpen(false)}
      />
    </div>
  )
}
