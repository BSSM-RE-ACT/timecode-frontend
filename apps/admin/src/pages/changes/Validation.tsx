import { periodName, type ChangeValidation } from '@timecode/api'
import { AlertBanner } from '@timecode/ui'
import { oncePerBlock } from '../../timetable/week'

type Props = {
  ready: boolean
  isPending: boolean
  error: Error | null
  data?: ChangeValidation
}

/** 등록 전 충돌 검증 결과 */
export function Validation({ ready, isPending, error, data }: Props) {
  return (
    <section className="flex flex-col gap-2.5" aria-live="polite">
      <h2 className="text-[17px] leading-[1.4] font-bold tracking-[-0.01em] text-fg">검증</h2>
      {!ready ? (
        <p className="text-sm text-fg-muted">바꿀 내용을 고르면 충돌을 바로 확인해요.</p>
      ) : error ? (
        <AlertBanner tone="error" label="오류">
          {error.message}
        </AlertBanner>
      ) : isPending || !data ? (
        <p className="text-sm text-fg-muted">확인하는 중…</p>
      ) : (
        <>
          {oncePerBlock(data.conflicts).map((i, n) => (
            <AlertBanner key={`c${n}`} tone="error" label="충돌">
              {i.period_number && `${periodName(i.period_number)} — `}
              {i.message}
            </AlertBanner>
          ))}
          {oncePerBlock(data.warnings).map((i, n) => (
            <AlertBanner key={`w${n}`} tone="changed" label="경고">
              {i.period_number && `${periodName(i.period_number)} — `}
              {i.message}
            </AlertBanner>
          ))}
          {data.ok && data.warnings.length === 0 && (
            <AlertBanner tone="success" label="성공">
              교사·교실 충돌이 없어요.
            </AlertBanner>
          )}
          <p className="text-xs leading-[1.4] text-fg-muted">
            {data.ok
              ? '등록하면 변경 기록이 남고, 학생 화면에 바뀐 칸으로 표시돼요.'
              : '충돌이 있으면 등록할 수 없어요.'}
          </p>
        </>
      )}
    </section>
  )
}
