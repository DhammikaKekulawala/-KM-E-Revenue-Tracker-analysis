// Labelled numeric input with inline error message.
export function NumField({ id, label, value, onChange, error, placeholder, suffix, autoFocus }) {
  return (
    <div className={'field' + (error ? ' has-error' : '')}>
      <label htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step="any"
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-invalid={!!error}
          aria-describedby={error ? id + '-err' : undefined}
          onWheel={(e) => e.currentTarget.blur()} // stop scroll from changing numbers
        />
        {suffix && <span className="suffix">{suffix}</span>}
      </div>
      {error && (
        <span className="field-error" id={id + '-err'}>
          {error}
        </span>
      )}
    </div>
  )
}
