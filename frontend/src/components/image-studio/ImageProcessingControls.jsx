import { Eraser, Layers, Sparkles, Stamp } from 'lucide-react'

/**
 * Reusable processing controls supporting sharpen, background removal,
 * studio backdrop presets, and multi-shop corner logo watermark positioning.
 */
export function ImageProcessingControls({
  options,
  onChange,
  backgroundPresets = [],
  logoPositions = [],
  shopConfig = {},
  disabled = false,
}) {
  const logoLabel = shopConfig?.logoText || 'Tclothes'

  const update = (patch) => {
    onChange({ ...options, ...patch })
  }

  return (
    <div className="studio-controls">
      <div className="studio-controls__section">
        <h3>Tùy chọn xử lý ảnh</h3>

        <label className="studio-toggle">
          <input
            type="checkbox"
            checked={Boolean(options.sharpen)}
            onChange={(event) => update({ sharpen: event.target.checked })}
            disabled={disabled}
          />
          <span className="studio-toggle__content">
            <strong>
              <Sparkles size={15} aria-hidden="true" /> Làm nét ảnh
            </strong>
            <small>Tăng độ rõ đường may, chất liệu vải và chi tiết trang phục</small>
          </span>
        </label>

        <label className="studio-toggle">
          <input
            type="checkbox"
            checked={Boolean(options.removeBackground)}
            onChange={(event) => {
              const checked = event.target.checked
              update({
                removeBackground: checked,
                replaceBackground: checked ? options.replaceBackground : false,
              })
            }}
            disabled={disabled}
          />
          <span className="studio-toggle__content">
            <strong>
              <Eraser size={15} aria-hidden="true" /> Xóa nền
            </strong>
            <small>Tách nền gốc khỏi sản phẩm (xuất PNG nền trong suốt nếu không chọn nền mới)</small>
          </span>
        </label>

        <label className="studio-toggle">
          <input
            type="checkbox"
            checked={Boolean(options.replaceBackground)}
            onChange={(event) => {
              const checked = event.target.checked
              update({
                replaceBackground: checked,
                removeBackground: checked ? true : options.removeBackground,
              })
            }}
            disabled={disabled}
          />
          <span className="studio-toggle__content">
            <strong>
              <Layers size={15} aria-hidden="true" /> Tạo nền mới cho sản phẩm
            </strong>
            <small>Thay nền sạch đồng bộ phong cách studio thời trang (tự tách nền gốc)</small>
          </span>
        </label>

        <fieldset
          className={`studio-fieldset ${!options.replaceBackground ? 'is-muted' : ''}`}
          disabled={disabled || !options.replaceBackground}
        >
          <legend>Kiểu nền sản phẩm</legend>
          <div className="studio-preset-grid" role="radiogroup" aria-label="Kiểu nền sản phẩm">
            {backgroundPresets.map((preset) => {
              const selected = options.backgroundStyle === preset.id
              return (
                <label
                  key={preset.id}
                  className={`studio-preset-card ${selected ? 'is-selected' : ''}`}
                  title={preset.description}
                >
                  <input
                    type="radio"
                    name="studio-background-style"
                    value={preset.id}
                    checked={selected}
                    onChange={() => update({ backgroundStyle: preset.id, replaceBackground: true, removeBackground: true })}
                  />
                  <span
                    className="studio-preset-swatch"
                    style={{ background: preset.swatch }}
                    aria-hidden="true"
                  />
                  <span className="studio-preset-name">{preset.label}</span>
                </label>
              )
            })}
          </div>
        </fieldset>

        <label className="studio-toggle">
          <input
            type="checkbox"
            checked={Boolean(options.addLogo)}
            onChange={(event) => update({ addLogo: event.target.checked })}
            disabled={disabled}
          />
          <span className="studio-toggle__content">
            <strong>
              <Stamp size={15} aria-hidden="true" /> Thêm logo &quot;{logoLabel}&quot; nhỏ ở góc ảnh
            </strong>
            <small>Đóng dấu nhận diện gọn nhẹ theo cấu hình từng shop</small>
          </span>
        </label>

        <fieldset
          className={`studio-fieldset ${!options.addLogo ? 'is-muted' : ''}`}
          disabled={disabled || !options.addLogo}
        >
          <legend>Vị trí logo</legend>
          <div className="studio-corner-grid" role="radiogroup" aria-label="Vị trí logo">
            {logoPositions.map((pos) => {
              const selected = options.logoPosition === pos.id
              return (
                <label key={pos.id} className={`studio-corner-option ${selected ? 'is-selected' : ''}`}>
                  <input
                    type="radio"
                    name="studio-logo-position"
                    value={pos.id}
                    checked={selected}
                    onChange={() => update({ logoPosition: pos.id, addLogo: true })}
                  />
                  <span>{pos.label}</span>
                  <small>{pos.id}</small>
                </label>
              )
            })}
          </div>
        </fieldset>
      </div>
    </div>
  )
}
