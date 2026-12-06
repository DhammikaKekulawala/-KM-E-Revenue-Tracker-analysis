import { createContext, useCallback, useContext, useMemo, useState } from 'react'

const ToastContext = createContext(null)
let seq = 0

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])

  const dismiss = useCallback((id) => setItems((xs) => xs.filter((x) => x.id !== id)), [])

  const push = useCallback(
    (type, text) => {
      const id = ++seq
      setItems((xs) => [...xs.slice(-2), { id, type, text }])
      setTimeout(() => dismiss(id), type === 'error' ? 6000 : 3000)
    },
    [dismiss]
  )

  const toast = useMemo(
    () => ({
      success: (t) => push('success', t),
      error: (t) => push('error', t),
      info: (t) => push('info', t),
    }),
    [push]
  )

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((x) => (
          <button key={x.id} className={'toast ' + x.type} onClick={() => dismiss(x.id)}>
            {x.text}
          </button>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
