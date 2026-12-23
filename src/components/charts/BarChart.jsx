import ChartFrame from './ChartFrame'
import { barPath, niceTicks } from '../../utils/chartMath'

const MAX_BAR = 48

// Çubuk grafik. Birden fazla seri varsa çubuklar yan yana çizilir.
// series:    [{ key, name, color }]
// reference: { value, color } verilirse o değere kesikli çizgi çekilir
// allLabels: kategori adlarında true; tarih gibi uzun listelerde sığanlar gösterilir
export default function BarChart({ data, series, title, reference, allLabels, formatValue }) {
  // Çubuk grafiği 0'dan başlamalı, yoksa boylar yanıltıcı olur
  const values = data.flatMap((d) => series.map((s) => d[s.key]))
  const ticks = niceTicks(0, Math.max(0, ...values, reference?.value ?? 0), { minStep: 1 })

  return (
    <ChartFrame
      data={data} series={series} ticks={ticks} title={title}
      allLabels={allLabels} formatValue={formatValue} banded
    >
      {({ xs, y, band, plotWidth, plotBottom }) => {
        // Yer varsa çubukların arasına 2px boşluk bırak
        const slot = Math.min(MAX_BAR, (band * 0.75) / series.length)
        const barWidth = slot > 6 ? slot - 2 : slot
        return (
          <>
            {data.map((d, i) => series.map((s, k) => {
              if (!(d[s.key] > 0)) return null
              const x = xs[i] - (slot * series.length) / 2 + k * slot + (slot - barWidth) / 2
              const top = y(d[s.key])
              return <path key={`${i}-${s.key}`} d={barPath(x, top, barWidth, plotBottom - top)} fill={s.color} />
            }))}
            {reference && (
              <line
                x1={0} x2={plotWidth} y1={y(reference.value)} y2={y(reference.value)}
                stroke={reference.color} strokeWidth={1.5} strokeDasharray="6 4"
              />
            )}
          </>
        )
      }}
    </ChartFrame>
  )
}
