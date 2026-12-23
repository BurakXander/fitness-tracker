import ChartFrame from './ChartFrame'
import { niceTicks, smoothPath } from '../../utils/chartMath'

// Çizgi grafik. Kütüphane kullanmadan SVG ile çizilir.
// series: [{ key, name, color, width, opacity, dots }]
export default function LineChart({ data, series, title, formatValue }) {
  // Eksen 0'dan başlamaz: kilo gibi küçük değişimler görünür kalmalı
  const values = data.flatMap((d) => series.map((s) => d[s.key]))
  const ticks = niceTicks(Math.min(...values), Math.max(...values))

  return (
    <ChartFrame data={data} series={series} ticks={ticks} title={title} formatValue={formatValue}>
      {({ xs, y, active }) => series.map((s) => {
        const points = data.map((d, i) => ({ x: xs[i], y: y(d[s.key]) }))
        return (
          <g key={s.key}>
            <path
              d={smoothPath(points)} fill="none" stroke={s.color}
              strokeWidth={s.width ?? 2} strokeOpacity={s.opacity ?? 1}
              strokeLinecap="round" strokeLinejoin="round"
            />
            {s.dots && points.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={s.dots} fill={s.color} fillOpacity={s.opacity ?? 1} />
            ))}
            {active !== null && (
              <circle className="chart-active-dot" cx={points[active].x} cy={points[active].y} r={5} fill={s.color} />
            )}
          </g>
        )
      })}
    </ChartFrame>
  )
}
