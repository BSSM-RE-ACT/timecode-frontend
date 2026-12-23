import { useState, type PointerEvent } from 'react'
import type { OpsMetrics } from '@timecode/api'

const W = 1140
const H = 200
const PAD = { left: 52, right: 12, top: 16, bottom: 28 }
const X_LABELS = [0, 3, 6, 9, 12, 15, 18, 21, 23]
const x = (hour: number) => PAD.left + (hour / 23) * (W - PAD.left - PAD.right)
const pad2 = (n: number) => String(n).padStart(2, '0')

/** 눈금 3칸이 1·2·2.5·5 단위로 떨어지게 */
function niceStep(max: number) {
  const raw = Math.max(max, 3) / 3
  const base = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 2.5, 5, 10].find((m) => m * base >= raw) ?? 10) * base
}

const axisLabel = (n: number) =>
  n >= 10_000 ? `${n / 10_000}만` : n >= 1000 ? `${n / 1000}천` : String(n)

/** 시간당 API 요청 수 선 그래프 (0~23시, 한국 시간) */
export function RequestChart({ hourly }: { hourly: OpsMetrics['hourly'] }) {
  const [hoverHour, setHoverHour] = useState<number | null>(null)
  const max = Math.max(0, ...hourly.map((h) => h.requests))
  const step = niceStep(max)
  const y = (n: number) => H - PAD.bottom - (n / (step * 3)) * (H - PAD.top - PAD.bottom)
  const hover = hourly.find((h) => h.hour === hoverHour)
  const last = hourly.at(-1)

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    const nearest = Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * 23)
    setHoverHour(Math.min(Math.max(nearest, 0), last?.hour ?? 0))
  }

  return (
    <div className="overflow-x-auto">
      <div className="relative min-w-[640px]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="오늘 시간대별 요청 수 선 그래프. 값은 표로 보기에서 확인할 수 있어요."
          className="block w-full"
          onPointerMove={onMove}
          onPointerLeave={() => setHoverHour(null)}
        >
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(i * step)}
                y2={y(i * step)}
                className={i === 0 ? 'stroke-line-strong' : 'stroke-line'}
              />
              <text
                x={PAD.left - 12}
                y={y(i * step) + 4}
                textAnchor="end"
                className="fill-fg-muted font-mono text-[11px]"
              >
                {axisLabel(i * step)}
              </text>
            </g>
          ))}
          {X_LABELS.map((h) => (
            <text
              key={h}
              x={x(h)}
              y={H - 8}
              textAnchor="middle"
              className="fill-fg-muted font-mono text-[11px]"
            >
              {pad2(h)}시
            </text>
          ))}
          {hover && (
            <line
              x1={x(hover.hour)}
              x2={x(hover.hour)}
              y1={PAD.top}
              y2={H - PAD.bottom}
              className="stroke-line-strong"
            />
          )}
          <polyline
            points={hourly.map((h) => `${x(h.hour)},${y(h.requests)}`).join(' ')}
            fill="none"
            strokeWidth={2}
            strokeLinejoin="round"
            className="stroke-chart"
          />
          {(hover ?? last) && (
            <circle
              cx={x((hover ?? last)!.hour)}
              cy={y((hover ?? last)!.requests)}
              r={hover ? 5 : 3.5}
              className="fill-chart"
            />
          )}
        </svg>
        {hover && (
          <div
            className="pointer-events-none absolute top-0 rounded-md border border-line bg-canvas px-3 py-2 text-xs whitespace-nowrap text-fg-secondary shadow-md"
            style={{
              left: `${(x(hover.hour) / W) * 100}%`,
              transform: hover.hour > 11 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
            }}
          >
            <p className="font-mono">
              {pad2(hover.hour)}:00–{pad2(hover.hour + 1)}:00
            </p>
            <p className="font-mono text-[13px] font-medium text-fg">
              {hover.requests.toLocaleString()}건
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
