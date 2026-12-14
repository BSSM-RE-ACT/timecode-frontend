import { useOutletContext } from 'react-router'
import { Button } from '@timecode/ui'
import { type StudentLayoutContext } from '../components/StudentLayout'
import { formatClass } from '../student-preferences'

type Props = {
  view: 'weekly' | 'today' | 'teachers' | 'rooms'
}

/** 시간표 조회 컴포넌트가 연결되기 전 공통 레이아웃의 진입 화면. */
export function StudentPage({ view }: Props) {
  const { preferences, openClassSettings } = useOutletContext<StudentLayoutContext>()
  const { selectedClass } = preferences
  const needsClass = view === 'weekly' || view === 'today'

  if (needsClass && !selectedClass) {
    return (
      <section className="mt-4 flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-xl border border-border-default bg-bg-surface p-5 text-center md:mt-0">
        <p aria-hidden="true" className="text-[32px] leading-[1.3] font-bold text-border-strong">
          —
        </p>
        <h1 className="text-sm font-medium">아직 내 반을 고르지 않았어요</h1>
        <p className="text-xs text-text-muted">반을 고르면 이 기기에 저장돼요</p>
        <Button
          variant="secondary"
          className="h-10 min-h-11 md:min-h-10"
          onClick={openClassSettings}
        >
          반 고르기
        </Button>
      </section>
    )
  }

  const title =
    view === 'weekly'
      ? formatClass(selectedClass)
      : view === 'today'
        ? '오늘 시간표'
        : view === 'teachers'
          ? '선생님 시간표'
          : '교실 시간표'

  return (
    <section className="mt-4 md:mt-0">
      <h1 className="text-xl font-bold tracking-[-0.01em] md:text-2xl">{title}</h1>
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-center">
        <p aria-hidden="true" className="text-[32px] leading-[1.3] font-bold text-border-strong">
          —
        </p>
        <p className="text-sm text-text-secondary">시간표 화면 준비 중</p>
      </div>
    </section>
  )
}

export function TeacherLoginPage() {
  return (
    <section>
      <h1 className="text-xl font-bold md:text-2xl">교사 로그인</h1>
      <p className="mt-3 text-sm text-text-secondary">교사 로그인 기능 준비 중</p>
    </section>
  )
}
