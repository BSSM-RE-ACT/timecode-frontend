import { useMemo, useState } from 'react'
import { TABS } from '../layout/nav'
import { Page } from '../layout/Page'
import { useBoard } from '../schedule/queries'
import { UndoButtons } from '../schedule/UndoButtons'
import { BoardSection } from './BoardSection'
import { indexBoard } from './board'
import { Select } from './Select'
import { LoadError, Skeleton } from './States'
import { SwapPanel } from './SwapPanel'
import { TipLayer } from './TipLayer'
import { useSaveSwap } from './useSaveSwap'
import { classesOf, columnsOf } from './week'
import { useSwapDraft } from './useSwapDraft'
import { useWeek } from './useWeek'
import { WeekNav } from './WeekNav'

/** 교사·학반·특별실 시간표를 한 화면에서 보고, 칸을 끌어 교체한다 (TCF-11) */
export function BoardPage() {
  const [week, setWeek] = useWeek()
  const [grade, setGrade] = useState(0)
  const query = useBoard(week)
  const board = query.data
  const draft = useSwapDraft(board)
  const save = useSaveSwap(draft)

  const shown = draft.preview ?? board
  const index = useMemo(() => (shown ? indexBoard(shown) : null), [shown])
  const grades = board ? [...new Set(classesOf(board).flatMap((g) => g.grade ?? []))].sort() : []

  const rows = useMemo(() => {
    if (!board || !index) return null
    const inGrade = (g: { grade: number | null }) => !grade || g.grade === grade
    const groups = classesOf(board).filter(inGrade)
    const ids = new Set(board.groups.filter(inGrade).map((g) => g.id))
    // 학년을 고르면 이번 주에 그 학년 수업이 있는 교사만
    const teaches = (id: number) =>
      [...(index.byTeacher.get(id)?.values() ?? [])].some((cs) =>
        cs.some((c) => ids.has(c.group_id)),
      )
    return {
      teachers: board.teachers
        .filter((t) => !grade || teaches(t.id))
        .map((t) => ({ id: t.id, label: t.name })),
      groups: groups.map((g, i) => ({
        id: g.id,
        label: g.code,
        lastOfGrade: i < groups.length - 1 && groups[i + 1]!.grade !== g.grade,
      })),
      rooms: board.rooms.filter((r) => r.is_special).map((r) => ({ id: r.id, label: r.name })),
    }
  }, [board, index, grade])

  const section = shown &&
    index && {
      days: shown.days,
      periods: columnsOf(shown),
      index,
      source: draft.source,
      target: draft.target,
      checks: draft.checks,
      onPick: draft.pick,
      onPlace: draft.place,
      onFail: draft.fail,
    }

  return (
    <Page
      title="3단 보기"
      description="칸을 끌어 놓으면 교체 미리보기. 바뀐 칸에 마우스를 올리면 원래 수업."
      tabs={TABS.timetable}
      actions={
        <>
          <UndoButtons />
          <Select
            aria-label="학년"
            value={grade}
            onChange={(e) => setGrade(Number(e.target.value))}
          >
            <option value={0}>전체 학년</option>
            {grades.map((g) => (
              <option key={g} value={g}>
                {g}학년
              </option>
            ))}
          </Select>
          <WeekNav
            week={week}
            onChange={(w) => {
              draft.clear()
              setWeek(w)
            }}
          />
        </>
      }
    >
      {query.isError ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : !board || !section || !rows ? (
        <Skeleton />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="sticky top-(--topbar) z-30 bg-canvas">
            <SwapPanel
              key={draft.pairId}
              board={board}
              draft={draft}
              saving={save.pending}
              saveError={save.error}
              onSave={save.run}
            />
          </div>
          <BoardSection
            {...section}
            title="교사"
            note={`${rows.teachers.length}명`}
            rows={rows.teachers}
            cells={index!.byTeacher}
            empty="등록된 교사가 없어요."
          />
          <BoardSection
            {...section}
            title="학반"
            note={`${rows.groups.length}개 반`}
            rows={rows.groups}
            cells={index!.byGroup}
            empty="등록된 학급이 없어요."
          />
          <BoardSection
            {...section}
            title="특별실"
            note="빈 칸 = 사용 가능"
            rows={rows.rooms}
            cells={index!.byRoom}
            empty="등록된 특별실이 없어요."
          />
        </div>
      )}
      <TipLayer />
    </Page>
  )
}
