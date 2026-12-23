import { useState } from 'react'
import useElementSize from './useElementSize'
import { labelWidth, linearScale, nearestIndex, pickLabels } from '../../utils/chartMath'

const AXIS_WIDTH = 44 // sağdaki değer ekseni
const LABEL_HEIGHT = 26 // alttaki etiketler
const TOP = 10
const TOOLTIP_WIDTH = 190

// Etiketi verilen genişliğe sığdırır, sığmıyorsa "…" ile kısaltır
const fitLabel = (text, width) => {
  if (labelWidth(text) <= width) return text
  return text.slice(0, Math.max(1, Math.floor(width / 6.6) - 1)) + '…'
}

// Çizgi ve çubuk grafiğin ortak iskeleti: ızgara, eksenler, bilgi kutusu ve klavye desteği.
// Asıl şekilleri children fonksiyonu çizer; ona hazır ölçekler verilir.
//
// data:    [{ label, ...değerler }]
// series:  [{ key, name, color }]
// ticks:   değer ekseninde gösterilecek sayılar
// banded:  true ise her veri bir sütun kaplar (çubuk grafik)
export default function ChartFrame({
  data, series, ticks, title, banded = false, allLabels = false,
  formatValue = String, children,
}) {
  const [boxRef, { width, height }] = useElementSize()
  const [active, setActive] = useState(null)

  const plotWidth = Math.max(0, width - AXIS_WIDTH)
  const plotBottom = Math.max(TOP, height - LABEL_HEIGHT)
  const band = plotWidth / data.length

  // Çubukta sütunun ortası, çizgide baştan sona eşit aralık
  const xs = data.map((_, i) => {
    if (banded) return band * (i + 0.5)
    if (data.length === 1) return plotWidth / 2
    return 6 + (i * (plotWidth - 12)) / (data.length - 1)
  })
  const y = linearScale([ticks[0], ticks[ticks.length - 1]], [plotBottom, TOP])

  const labels = data.map((d) => (allLabels ? fitLabel(d.label, band - 4) : d.label))
  const visibleLabels = allLabels ? labels.map((_, i) => i) : pickLabels(labels, xs)

  // Veri değişince (ör. aralık 1A'dan 1H'ye) eski sıra numarası boşa düşebilir
  const row = active === null ? null : data[active]

  const handlePointer = (e) => {
    const left = e.currentTarget.getBoundingClientRect().left
    setActive(nearestIndex(xs, e.clientX - left))
  }

  // Ok tuşlarıyla noktalar arasında gezinme
  const handleKey = (e) => {
    const last = data.length - 1
    if (e.key === 'ArrowRight') setActive((i) => (i === null ? 0 : Math.min(i + 1, last)))
    else if (e.key === 'ArrowLeft') setActive((i) => (i === null ? last : Math.max(i - 1, 0)))
    else if (e.key === 'Escape') setActive(null)
    else return
    e.preventDefault()
  }

  // Kutu noktanın sağında durur, sığmazsa soluna geçer
  const tooltipLeft = row
    ? Math.max(0, xs[active] + 12 + TOOLTIP_WIDTH > width ? xs[active] - 12 - TOOLTIP_WIDTH : xs[active] + 12)
    : 0

  return (
    <div className="chart-box" ref={boxRef}>
      {width > 0 && (
        <svg
          className="chart-svg" width={width} height={height}
          role="img" aria-label={title} tabIndex={0}
          onPointerMove={handlePointer}
          onPointerDown={handlePointer}
          // Dokunmatikte parmak kalkınca kutu ekranda kalsın, fare çıkınca kapansın
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
          onKeyDown={handleKey}
          onBlur={() => setActive(null)}
        >
          {/* Şeffaf zemin: boş alana gelince de imleç yakalansın */}
          <rect width={width} height={height} fill="transparent" />

          {ticks.map((t) => (
            <g key={t}>
              <line className="chart-gridline" x1={0} x2={plotWidth} y1={y(t)} y2={y(t)} />
              <text className="chart-label" x={plotWidth + 8} y={y(t)} dy="0.35em">{formatValue(t)}</text>
            </g>
          ))}

          {visibleLabels.map((i) => {
            // Kenardaki etiketler dışarı taşmasın
            const half = labelWidth(labels[i]) / 2
            const x = Math.min(Math.max(xs[i], half), width - half)
            return (
              <text key={i} className="chart-label" x={x} y={height - 6} textAnchor="middle">{labels[i]}</text>
            )
          })}

          {row && (banded
            ? <rect className="chart-hover" x={xs[active] - band / 2} y={TOP} width={band} height={plotBottom - TOP} />
            : <line className="chart-cursor" x1={xs[active]} x2={xs[active]} y1={TOP} y2={plotBottom} />)}

          {children({ xs, y, band, plotWidth, plotBottom, active: row ? active : null })}
        </svg>
      )}

      {row && (
        <div className="chart-tooltip" style={{ left: tooltipLeft, width: TOOLTIP_WIDTH }} aria-live="polite">
          <b>{row.label}</b>
          {series.map((s) => (
            <span key={s.key}>
              <i className="dot" style={{ background: s.color, opacity: s.opacity }} />
              {s.name}
              <strong>{formatValue(row[s.key])}</strong>
            </span>
          ))}
        </div>
      )}

      {/* Ekran okuyucular grafiği göremez, aynı veriyi tablo olarak okur */}
      <table className="visually-hidden">
        <caption>{title}</caption>
        <thead>
          <tr><th>Etiket</th>{series.map((s) => <th key={s.key}>{s.name}</th>)}</tr>
        </thead>
        <tbody>
          {data.map((d, i) => (
            <tr key={i}><td>{d.label}</td>{series.map((s) => <td key={s.key}>{formatValue(d[s.key])}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
