// Grafiklerin matematiği. React'e bağlı değildir, bu yüzden testleri kolaydır.

// Bir sayıyı okunaklı bir eksen adımına yuvarlar: 1, 2, 5 ve bunların 10 katları.
const niceStep = (raw) => {
  const power = Math.pow(10, Math.floor(Math.log10(raw)))
  const ratio = raw / power
  if (ratio <= 1) return power
  if (ratio <= 2) return 2 * power
  if (ratio <= 5) return 5 * power
  return 10 * power
}

// En küçük ve en büyük değeri kapsayan, eşit aralıklı eksen değerleri üretir.
// Örnek: niceTicks(0, 87) => [0, 20, 40, 60, 80, 100]
export function niceTicks(min, max, { count = 5, minStep = 0 } = {}) {
  // Bütün değerler aynıysa aralık 0 olur; bölme hatası olmasın diye genişletilir
  const range = max - min || Math.abs(max) * 0.1 || 1
  const step = Math.max(niceStep(range / count), minStep)
  const first = Math.floor(min / step)
  const last = Math.max(Math.ceil(max / step), first + 1)
  const ticks = []
  for (let i = first; i <= last; i++) {
    // toFixed: 0.1 + 0.2 = 0.30000000000000004 gibi ondalık hatalarını temizler
    ticks.push(Number((i * step).toFixed(6)))
  }
  return ticks
}

// Veri değerini (domain) piksel konumuna (range) çeviren fonksiyon döndürür.
export function linearScale([d0, d1], [r0, r1]) {
  const span = d1 - d0 || 1
  return (value) => r0 + ((value - d0) / span) * (r1 - r0)
}

// Noktalardan geçen yumuşak bir SVG yolu çizer.
// Eğim, komşu iki eğimin küçüğüyle sınırlanır; böylece eğri veride olmayan
// bir tepe veya çukur oluşturmaz (monoton kübik eğri).
export function smoothPath(points) {
  if (points.length === 0) return ''
  const n = points.length
  const slopes = []
  for (let i = 0; i < n - 1; i++) {
    slopes.push((points[i + 1].y - points[i].y) / (points[i + 1].x - points[i].x || 1))
  }
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0] ?? 0
    if (i === n - 1) return slopes[n - 2]
    const a = slopes[i - 1]
    const b = slopes[i]
    // Yön değişiyorsa nokta bir tepe veya çukurdur, eğim 0 olmalı
    if (a * b <= 0) return 0
    return Math.sign(a) * Math.min(Math.abs(a + b) / 2, 3 * Math.abs(a), 3 * Math.abs(b))
  })

  let path = `M${points[0].x},${points[0].y}`
  for (let i = 0; i < n - 1; i++) {
    const p = points[i]
    const q = points[i + 1]
    const third = (q.x - p.x) / 3
    path += `C${p.x + third},${p.y + tangents[i] * third}`
      + ` ${q.x - third},${q.y - tangents[i + 1] * third}`
      + ` ${q.x},${q.y}`
  }
  return path
}

// Yalnızca üst köşeleri yuvarlak olan çubuk yolu. Alt kenar eksene düz oturur.
export function barPath(x, y, width, height, radius = 4) {
  const r = Math.max(0, Math.min(radius, width / 2, height))
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}`
    + `H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`
}

// Etiketin yaklaşık piksel genişliği (12px yazı için)
export const labelWidth = (text) => String(text).length * 6.6

// Üst üste binmeyecek etiketlerin sıra numaralarını seçer.
export function pickLabels(labels, xs, gap = 20) {
  const picked = []
  let lastEnd = -Infinity
  labels.forEach((label, i) => {
    const half = labelWidth(label) / 2
    if (xs[i] - half >= lastEnd + (picked.length ? gap : 0)) {
      picked.push(i)
      lastEnd = xs[i] + half
    }
  })
  return picked
}

// Verilen x konumuna en yakın noktanın sıra numarası
export function nearestIndex(xs, x) {
  let best = 0
  xs.forEach((value, i) => {
    if (Math.abs(value - x) < Math.abs(xs[best] - x)) best = i
  })
  return best
}
