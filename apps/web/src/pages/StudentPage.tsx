import { useOutletContext } from 'react-router'
import { Button } from '@timecode/ui'
import { type StudentLayoutContext } from '../components/StudentLayout'
import { WeeklyClassPage } from '../components/WeeklyClassPage'
import { WeeklyTargetPage } from '../components/WeeklyTargetPage'

type Props = {
  view: 'weekly' | 'today' | 'teachers' | 'rooms'
}

export function StudentPage({ view }: Props) {
  const { preferences, openClassSettings } = useOutletContext<StudentLayoutContext>()
  const { selectedClass } = preferences
  if (view === 'teachers' || view === 'rooms') {
    return <WeeklyTargetPage key={view} target={view} />
  }

  if (!selectedClass) {
    return (
      <section className="mt-4 flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface p-5 text-center md:mt-0">
        <p aria-hidden="true" className="text-[32px] leading-[1.3] font-bold text-line-strong">
          —
        </p>
        <h1 className="text-sm font-medium">아직 내 반을 고르지 않았어요</h1>
        <p className="text-xs text-fg-muted">반을 고르면 이 기기에 저장돼요</p>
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

  if (view === 'weekly') {
    return <WeeklyClassPage selectedClass={selectedClass} onOpenSettings={openClassSettings} />
  }

  return (
    <section className="mt-4 md:mt-0">
      <h1 className="text-xl font-bold tracking-[-0.01em] md:text-2xl">오늘 시간표</h1>
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-center">
        <p aria-hidden="true" className="text-[32px] leading-[1.3] font-bold text-line-strong">
          —
        </p>
        <p className="text-sm text-fg-secondary">시간표 화면 준비 중</p>
      </div>
    </section>
  )
}
