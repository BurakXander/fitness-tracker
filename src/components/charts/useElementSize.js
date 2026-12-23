import { useEffect, useRef, useState } from 'react'

// Bir elementin genişliğini ve yüksekliğini izler.
// Ekran döndüğünde veya pencere küçüldüğünde grafik yeniden çizilsin diye kullanılır.
export default function useElementSize() {
  const ref = useRef(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width, height })
    })
    observer.observe(ref.current)
    // Component ekrandan kalkınca izlemeyi bırak
    return () => observer.disconnect()
  }, [])

  return [ref, size]
}
