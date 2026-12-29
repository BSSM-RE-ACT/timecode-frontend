import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button, tabClassName, Tabs } from '@timecode/ui'
import { errorText } from '../http'
import { Page } from '../layout/Page'
import type { Term } from '../master/api'
import { FormDialog, QueryGate } from '../master/ui'
import { today } from '../schedule/dates'
import { Select } from '../timetable/Select'
import { TipLayer } from '../timetable/TipLayer'
import { BoardStep } from './BoardStep'
import { LessonsStep } from './LessonsStep'
import { emptyPlan, planFromSlots } from './model'
import { SheetStep } from './SheetStep'
import { TimesStep } from './TimesStep'
import { usePlan, type PlanStore } from './usePlan'
import { fetchBaseSlots, usePlanData, type PlanData } from './usePlanData'

const STEPS = [
  { key: 'sheet', label: '표에 입력' },
  { key: 'lessons', label: '수업 목록' },
  { key: 'times', label: '안 되는 시간' },
  { key: 'board', label: '배치·저장' },
] as const

/** 아직 시작하지 않은 가장 가까운 학기, 없으면 마지막 학기 */
const defaultTerm = (terms: Term[]) =>
  terms.find((t) => t.start_date > today()) ?? terms.at(-1) ?? null

/** 새 학기 기본 시간표 짜기: 표나 목록으로 수업 넣기 → 안 되는 시간 → 자동 배치하고 고쳐서 저장 (TCF-47) */
export function PlanPage() {
  const { terms, data, queries } = usePlanData()
  const [params, setParams] = useSearchParams()
  const sorted = [...(terms.data ?? [])].sort((a, b) => a.start_date.localeCompare(b.start_date))
  const term =
    sorted.find((t) => String(t.id) === params.get('term')) ?? defaultTerm(sorted) ?? undefined

  return (
    <Page
      title="새 학기 시간표"
      description="표에 바로 입력하거나, 수업 목록을 넣으면 겹치지 않게 배치해 줘요. 저장하기 전에는 이 브라우저에만 남아요."
      actions={
        term && (
          <Select
            aria-label="짤 학기"
            value={term.id}
            onChange={(e) => setParams({ term: e.target.value })}
          >
            {sorted.map((t) => (
              <option key={t.id} value={t.id}>
                {t.code}
              </option>
            ))}
          </Select>
        )
      }
    >
      <QueryGate queries={queries}>
        {!term ? (
          <p className="py-16 text-center text-sm text-fg-secondary">
            등록된 학기가 없어요. <TermLink />
          </p>
        ) : (
          data && <Planner key={term.id} term={term} terms={sorted} data={data} />
        )}
      </QueryGate>
      <TipLayer />
    </Page>
  )
}

const TermLink = () => (
  <Link to="/master/terms" className="font-medium text-brand-500 underline underline-offset-2">
    학기 추가하러 가기
  </Link>
)

function Planner({ term, terms, data }: { term: Term; terms: Term[]; data: PlanData }) {
  const store = usePlan(term.id, data.homeRooms)
  const [params, setParams] = useSearchParams()
  const [resetting, setResetting] = useState(false)
  const { plan } = store
  if (!plan) return <Start term={term} terms={terms} data={data} store={store} />

  const step = STEPS.find((s) => s.key === params.get('step'))?.key ?? 'sheet'
  const go = (key: string) => setParams({ term: String(term.id), step: key })
  const common = { plan, store, data }
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs>
          {STEPS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-current={s.key === step ? 'step' : undefined}
              className={tabClassName(s.key === step)}
              onClick={() => go(s.key)}
            >
              {s.label}
            </button>
          ))}
        </Tabs>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={!store.canUndo} onClick={store.undo}>
            한 단계 되돌리기
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setResetting(true)}>
            비우고 새로 시작
          </Button>
        </div>
      </div>
      {step === 'sheet' && <SheetStep {...common} />}
      {step === 'lessons' && <LessonsStep {...common} />}
      {step === 'times' && <TimesStep {...common} />}
      {step === 'board' && <BoardStep {...common} term={term} />}
      {resetting && (
        <FormDialog
          title="비우고 새로 시작할까요?"
          submitLabel="비우기"
          pending={false}
          onClose={() => setResetting(false)}
          onSubmit={() => {
            // 비운 뒤에도 이 컴포넌트는 남아 있어서, 창을 닫지 않으면 새로 시작할 때 또 뜬다
            setResetting(false)
            store.reset()
          }}
        >
          <p className="text-sm leading-[1.5] text-fg-secondary">
            {term.code} 학기에 짜던 수업 목록과 배치가 이 브라우저에서 사라지고 되돌릴 수 없어요.
            이미 저장한 기본 시간표는 그대로예요.
          </p>
        </FormDialog>
      )}
    </div>
  )
}

type StartProps = { term: Term; terms: Term[]; data: PlanData; store: PlanStore }

function Start({ term, terms, data, store }: StartProps) {
  // 학기가 끝났으면 마지막 날, 아직이면 첫날에 쓰는 시간표를 가져온다
  const [sourceId, setSourceId] = useState(() => (terms[terms.indexOf(term) - 1] ?? term).id)
  const loading = useMutation({
    mutationFn: async () => {
      const source = terms.find((t) => t.id === sourceId)!
      const now = today()
      const day =
        now < source.start_date ? source.start_date : now > source.end_date ? source.end_date : now
      const plan = planFromSlots(term.id, await fetchBaseSlots(source.id), day, data.homeRooms)
      if (!plan.lessons.length) throw new Error(`${source.code} 학기에는 기본 시간표가 없어요.`)
      return plan
    },
    onSuccess: store.set,
  })
  const error = loading.error
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-[17px] leading-[1.4] font-bold text-fg">
          {term.code} 학기 시간표를 어디서 시작할까요?
        </h2>
        <p className="text-sm leading-[1.6] text-fg-secondary">
          지난 시간표를 불러오면 과목·시수·교사·교실·연속 수업이 그대로 채워져요. 달라진 것만 고친
          뒤 다시 배치하면 돼요.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="불러올 학기"
            className="h-10"
            value={sourceId}
            onChange={(e) => setSourceId(Number(e.target.value))}
          >
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.code}
              </option>
            ))}
          </Select>
          <Button disabled={loading.isPending} onClick={() => loading.mutate()}>
            {loading.isPending ? '불러오는 중…' : '이 학기 시간표 불러오기'}
          </Button>
          <Button variant="secondary" onClick={() => store.set(emptyPlan(term.id))}>
            빈 표에 직접 입력
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-cancel-fg">
            {error instanceof Error ? error.message : errorText(error)}
          </p>
        )}
      </section>
      <p className="text-sm text-fg-secondary">
        짤 학기가 목록에 없나요? <TermLink />
      </p>
    </div>
  )
}
