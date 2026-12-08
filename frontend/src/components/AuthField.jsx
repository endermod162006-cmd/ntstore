import { useState } from 'react'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'

/**
 * Reusable accessible input control for authentication forms.
 * Supports leading icon, error messaging with icon, and password visibility toggle.
 */
export function AuthField({
  id,
  label,
  name,
  type = 'text',
  value,
  onChange,
  placeholder,
  autoComplete,
  icon: Icon,
  error,
  required = false,
  hint,
  disabled = false,
  ...inputAttributes
}) {
  const [showPassword, setShowPassword] = useState(false)
  const isPassword = type === 'password'
  const inputType = isPassword && showPassword ? 'text' : type
  const errorId = `${id}-error`
  const hintId = `${id}-hint`

  const describedBy = [
    error ? errorId : null,
    hint && !error ? hintId : null,
  ].filter(Boolean).join(' ') || undefined

  return (
    <div className="auth-field">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <div className={`auth-input-wrap ${error ? 'is-invalid' : ''}`}>
        {Icon && <Icon className="auth-input-wrap__icon" size={18} strokeWidth={1.8} aria-hidden="true" />}
        <input
          {...inputAttributes}
          id={id}
          name={name}
          type={inputType}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
        />
        {isPassword && (
          <button
            type="button"
            className="auth-password-toggle"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? `Ẩn ${label.toLocaleLowerCase('vi')}` : `Hiện ${label.toLocaleLowerCase('vi')}`}
            aria-pressed={showPassword}
          >
            {showPassword ? <Eye size={18} strokeWidth={1.8} aria-hidden="true" /> : <EyeOff size={18} strokeWidth={1.8} aria-hidden="true" />}
          </button>
        )}
      </div>
      {error && (
        <p id={errorId} className="auth-field__error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="auth-field__hint">
          {hint}
        </p>
      )}
    </div>
  )
}
