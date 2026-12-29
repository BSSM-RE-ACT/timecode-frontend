import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertBanner, Button, cn } from '@timecode/ui'
import type { Term } from '../master/api'
import { josa } from '../josa'
import { showSnackbar } from '../schedule/snackbarStore'
import { Select } from '../timetable/Select'
import { apply, optionsFor, VIEW_KEY, type Option, type View } from './board'
import { Grid, shortages, slotName, type Plan } from './model'
import { PlanTable } from './PlanTable'
import { SaveDialog } from './SaveDialog'
import { runSolve, solve, type Progress } from './solve'
import type { PlanStore } from './usePlan'
import type { PlanData } from './usePlanData'

type Props = { plan: Plan; store: PlanStore; data: PlanData; term: Term }

/** 자동 배치하고, 칸을 눌러 손으로 옮기고, 기본 시간표로 저장한다 */
export function BoardStep({ plan, store, data, term }: Props) {
  const [view, setView] = useState<View>('group')
  const [selected, setSelected] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const [progress, setProgress] = useState<Progress | null>(null)
  const [saving, setSaving] = useState(false)
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])

  const grid = useMemo(() => new Grid(plan, data.homeRooms), [plan, data.homeRooms])
  const lacking = useMemo(() => shortages(plan, data.homeRooms), [plan, data.homeRooms])
  const card = selected === null ? -1 : (grid.index.get(selected) ?? -1)
  const options = useMemo(
    () => (card === -1 ? null : optionsFor(new Grid(plan, data.homeRooms), card)),
    [plan, data.homeRooms, card],
  )
  const unplaced = grid.unplaced()
  const running = progress !== null

  const select = (id: string | null) => {
    setSelected(id)
    setProblem('')
  }
  const cardName = (c: number) => {
    const { lesson } = grid.cards[c]!
    return `${lesson.groupIds.map(data.group).join('·')} ${data.subject(lesson.subjectId)}`
  }
  const resourceName = (key: string) => {
    const id = Number(key.slice(1))
    if (key[0] === 'g') return data.group(id)
    return key[0] === 't' ? `${data.teacher(id)} 선생님` : data.room(id)
  }
  /** 카드가 부딪히는 것: '김민준 선생님(1-3 수학)' */
  const busyText = (c: number, others: number[]) =>
    others
      .map((o) => {
        const shared = grid.resources[c]!.filter((r) => grid.resources[o]!.includes(r))
        return `${shared.map(resourceName).join(', ')} (${cardName(o)})`
      })
      .join(', ')
  const reason = (option: Extract<Option, { ok: false }>) => {
    const { why, start } = option
    if (why.kind === 'edge') return '점심시간이나 하루를 넘어서 이어지는 수업을 놓을 수 없어요.'
    if (why.kind === 'same') return '같은 수업이라 바꿔도 시간표가 그대로예요.'
    if (why.kind === 'closed') return `${slotName(start)}에는 학교 전체가 수업하지 않아요.`
    if (why.kind === 'off')
      return `${data.teacher(why.teacherId)} 선생님이 수업할 수 없는 시간이에요.`
    if (why.kind === 'stuck' && why.cards.some((c) => grid.fixed[c]))
      return `고정한 수업이 있어요: ${busyText(card, why.cards)}`
    return why.kind === 'stuck'
      ? `겹치는 수업이 있고 자리를 맞바꿀 수도 없어요: ${busyText(card, why.cards)}`
      : `겹치는 수업이 있어요: ${busyText(card, why.cards)}`
  }

  const place = (id: string, slot: number) => {
    const next = new Grid(plan, data.homeRooms)
    const c = next.index.get(id)
    if (c === undefined) return
    if (next.fixed[c]) return setProblem('고정한 수업이에요. 고정을 풀고 옮겨 주세요.')
    const option = (id === selected && options ? options : optionsFor(next, c))[slot]!
    if (!option.ok) {
      setSelected(id)
      return setProblem(reason(option))
    }
    if (apply(next, c, option)) {
      store.set(next.toPlan())
      select(null)
    }
  }
  const setFixed = (cards: number[], on: boolean) => {
    const list = new Set(cards.map((c) => grid.cards[c]!.id))
    const rest = plan.fixed.filter((id) => !list.has(id))
    store.set({ ...plan, fixed: on ? [...rest, ...list] : rest })
  }

  const run = async (fresh: boolean) => {
    select(null)
    const control = new AbortController()
    abort.current = control
    setProgress({ phase: 'place', done: 0, left: unplaced.length })
    const seed = Math.floor(Math.random() * 2 ** 31)
    const done = await runSolve(
      solve(plan, data.homeRooms, { fresh, seed }),
      setProgress,
      control.signal,
    )
    setProgress(null)
    if (!done) return
    store.set(done)
    const left = new Grid(done, data.homeRooms).unplaced().length
    showSnackbar(
      left ? `수업 ${left}개는 넣을 자리를 찾지 못했어요.` : '겹치지 않게 모두 배치했어요.',
    )
  }

  if (!plan.lessons.length)
    return (
      <p className="py-16 text-center text-sm text-fg-muted">
        먼저 ‘표에 입력’이나 ‘수업 목록’에서 수업을 넣어 주세요.
      </p>
    )

  const same =
    card === -1
      ? []
      : grid.cards.flatMap((c, i) =>
          grid.at[i] !== -1 && c.lesson.subjectId === grid.cards[card]!.lesson.subjectId ? [i] : [],
        )
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {running ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => abort.current?.abort()}>
                그만하기
              </Button>
              <p role="status" className="text-sm text-fg-secondary">
                {progress.phase === 'place'
                  ? `배치하는 중… 남은 수업 ${progress.left}개`
                  : `다듬는 중… ${Math.round(progress.done * 100)}%`}
              </p>
            </>
          ) : (
            <>
              {unplaced.length > 0 && unplaced.length < grid.cards.length && (
                <Button size="sm" onClick={() => run(false)}>
                  남은 수업만 넣기
                </Button>
              )}
              <Button
                size="sm"
                variant={unplaced.length === grid.cards.length ? 'primary' : 'secondary'}
                onClick={() => run(true)}
              >
                {unplaced.length === grid.cards.length ? '자동 배치' : '전부 다시 배치'}
              </Button>
              <p className="text-xs text-fg-muted">
                고정한 수업 {plan.fixed.length}개는 움직이지 않아요.
              </p>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <Select aria-label="보기" value={view} onChange={(e) => setView(e.target.value as View)}>
            <option value="group">학급별</option>
            <option value="teacher">교사별</option>
            <option value="room">교실별</option>
          </Select>
          <Button
            size="sm"
            disabled={running || unplaced.length === grid.cards.length}
            onClick={() => setSaving(true)}
          >
            기본 시간표로 저장
          </Button>
        </div>
      </div>

      {lacking.length > 0 && (
        <AlertBanner tone="error" label="시간 부족">
          {lacking
            .map((x) => {
              const name = resourceName(x.resource)
              return `${josa(name, '은', '는')} ${x.hours}시간인데 쓸 수 있는 시간이 ${x.room}칸이에요.`
            })
            .join(' ')}
        </AlertBanner>
      )}

      {unplaced.length > 0 && !running && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-fg">
            아직 넣지 못한 수업 <span className="font-mono">{unplaced.length}</span>
          </h2>
          <ul className="flex max-h-40 flex-wrap gap-1.5 overflow-auto">
            {unplaced.map((c) => {
              const { id, size, lesson } = grid.cards[c]!
              return (
                <li key={id}>
                  <button
                    type="button"
                    draggable
                    aria-pressed={id === selected}
                    data-tip={`${cardName(c)}\n${lesson.teacherIds.map(data.teacher).join(', ')}`}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', id)
                      select(id)
                    }}
                    onClick={() => select(id === selected ? null : id)}
                    className={cn(
                      'h-8 rounded-md border px-2.5 text-[13px]',
                      id === selected
                        ? 'border-brand-500 bg-brand-50 text-brand-600'
                        : 'border-line-strong hover:bg-subtle',
                    )}
                  >
                    {cardName(c)}
                    {size > 1 && <span className="text-fg-muted"> {size}시간</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <div className="sticky top-12 z-30 flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-line bg-canvas py-2 text-sm md:top-0">
        {card === -1 ? (
          <p className="text-fg-secondary">
            {problem || '수업을 누르면 옮길 수 있는 칸이 점선으로 보여요. 끌어 놓아도 돼요.'}
          </p>
        ) : (
          <>
            <p className="min-w-0">
              <span className="font-medium">{cardName(card)}</span>{' '}
              <span className="text-fg-secondary">
                {grid.cards[card]!.lesson.teacherIds.map(data.teacher).join(', ')}
                {grid.at[card] !== -1 && ` · ${slotName(grid.at[card]!)}`}
              </span>
              {!problem && options?.every((o) => !o.ok) && (
                <span className="block text-[13px] text-fg-secondary">
                  바로 놓을 수 있는 칸이 없어요. 겹치는 이유를 보려면 놓고 싶은 칸을 눌러 주세요.
                </span>
              )}
              {problem && (
                <span role="alert" className="block text-[13px] text-cancel-fg">
                  {problem}
                </span>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              {grid.at[card] !== -1 && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setFixed([card], !grid.fixed[card])}
                  >
                    {grid.fixed[card] ? '고정 풀기' : '고정'}
                  </Button>
                  {same.length > 1 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setFixed(same, !grid.fixed[card])}
                    >
                      {data.subject(grid.cards[card]!.lesson.subjectId)} 전부{' '}
                      {grid.fixed[card] ? '고정 풀기' : '고정'}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const next = new Grid(plan, data.homeRooms)
                      next.take(card)
                      next.fixed[card] = false
                      store.set(next.toPlan())
                    }}
                  >
                    빼 두기
                  </Button>
                </>
              )}
              <Button size="sm" variant="ghost" onClick={() => select(null)}>
                선택 해제
              </Button>
            </div>
          </>
        )}
      </div>

      <div className={cn(running && 'pointer-events-none opacity-50')}>
        <PlanTable
          grid={grid}
          plan={plan}
          data={data}
          view={view}
          prefix={VIEW_KEY[view]}
          card={card}
          options={options}
          onSelect={select}
          onPlace={place}
        />
      </div>

      {saving && (
        <SaveDialog
          plan={plan}
          term={term}
          data={data}
          unplaced={unplaced.length}
          onClose={() => setSaving(false)}
        />
      )}
    </div>
  )
}
