import { useState } from 'react'

// Göster / gizle butonlu şifre kutusu
export default function PasswordInput({ id, value, onChange, invalid, placeholder, autoComplete, name }) {
  const [show, setShow] = useState(false)
  return (
    <div className="password-wrap">
      <input
        id={id}
        name={name}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        className={invalid ? 'invalid' : ''}
        placeholder={placeholder}
        autoComplete={autoComplete}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Şifreyi gizle' : 'Şifreyi göster'}
      >
        {show ? 'Gizle' : 'Göster'}
      </button>
    </div>
  )
}
