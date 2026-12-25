import { useState } from 'react'
import { Button } from '@timecode/ui'
import { LessonList } from '../components/LessonList'
import { loadLastWeek } from '../offline-timetable'
import { weekLabel } from '../weekly-date'

export function OfflinePage() {
  const [snapshot] = useState(loadLastWeek)
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-5 py-8 md:px-6 md:py-16">
      <div role="status" className="mb-6 rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-600">
        <p className="font-semibold">오프라인 상태예요</p>
        <p className="mt-1 break-keep">
          {snapshot
            ? '마지막으로 본 공개 시간표예요. 이후 변경 사항은 연결되면 확인해 주세요.'
            : '저장된 시간표가 없어요. 연결 후 학급·선생님·교실 시간표를 한 번 열어 주세요.'}
        </p>
      </div>
      {snapshot && (
        <>
          <h1 className="text-xl font-bold wrap-anywhere md:text-2xl">{snapshot.label} 시간표</h1>
          <p className="mt-2 font-mono text-sm">{weekLabel(snapshot.week)}</p>
          <p className="mt-2 text-xs text-fg-secondary">
            마지막 조회{' '}
            {new Date(snapshot.updatedAt).toLocaleString('ko-KR', {
              timeZone: 'Asia/Seoul',
              dateStyle: 'short',
              timeStyle: 'short',
            })}{' '}
            (한국 시간)
          </p>
          <LessonList days={snapshot.days} />
        </>
      )}
      <Button
        className="mt-6 min-h-11"
        variant="secondary"
        onClick={() => window.location.reload()}
      >
        다시 연결
      </Button>
    </main>
  )
}
