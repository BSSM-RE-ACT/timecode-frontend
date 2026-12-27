import { useState } from 'react'
import { blockOf, periodName } from '@timecode/api'
import { Button, cn } from '@timecode/ui'
import { Page } from '../layout/Page'
import { TABS } from '../layout/nav'
import {
  useList,
  useRemove,
  useSave,
  type DaySchedule,
  type Holiday,
  type PeriodSet,
  type Term,
} from './api'
import { FieldInput } from './ResourcePage'
import { Badge, FormDialog, QueryGate, RowButton, Table, inputClass } from './ui'
import { useToast } from './useToast'
import {
  MAX_PERIOD,
  checkPeriods,
  currentTerm,
  termOn,
  withBreaks,
  type PeriodTime,
} from './validate'

const SET_NAMES = ['기본', '단축', '시험'] as const
const mono = 'font-mono text-[13px] text-fg-secondary'

const dateLabel = (date: string) => {
  const weekday = new Intl.DateTimeFormat('ko-KR', { weekday: 'short', timeZone: 'UTC' })
  return `${date.replaceAll('-', '.')} ${weekday.format(new Date(`${date}T00:00:00Z`))}`
}

export function PeriodsPage() {
  const terms = useList('terms')
  const sets = useList('period-sets')
  const holidays = useList('holidays')
  const daySchedules = useList('day-schedules')
  const toast = useToast()
  const [day, setDay] = useState<Holiday | 'new' | null>(null)

  return (
    <Page
      title="교시표 · 휴일"
      description="기본 / 단축 / 시험 교시표와 휴일"
      tabs={TABS.master}
      actions={
        <Button
          size="sm"
          disabled={!terms.data || !sets.data || !holidays.data || !daySchedules.data}
          onClick={() => setDay('new')}
        >
          휴일·일정 추가
        </Button>
      }
    >
      <QueryGate queries={[terms, sets, holidays, daySchedules]}>
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
          <PeriodSets terms={terms.data ?? []} sets={sets.data ?? []} onDone={toast.show} />
          <SpecialDays
            holidays={holidays.data ?? []}
            daySchedules={daySchedules.data ?? []}
            sets={sets.data ?? []}
            onEdit={setDay}
            onDone={toast.show}
          />
        </div>
      </QueryGate>
      {day && (
        <DayDialog
          editing={day === 'new' ? null : day}
          terms={terms.data ?? []}
          sets={sets.data ?? []}
          taken={[...(holidays.data ?? []), ...(daySchedules.data ?? [])].map((d) => d.date)}
          onClose={() => setDay(null)}
          onDone={toast.show}
        />
      )}
      {toast.node}
    </Page>
  )
}

type PeriodSetsProps = { terms: Term[]; sets: PeriodSet[]; onDone: (text: string) => void }

function PeriodSets({ terms, sets, onDone }: PeriodSetsProps) {
  const [termId, setTermId] = useState<number | null>(null)
  const [name, setName] = useState<string>(SET_NAMES[0])
  const [editing, setEditing] = useState(false)
  const term = terms.find((t) => t.id === termId) ?? currentTerm(terms)
  const set = sets.find((s) => s.term_id === term?.id && s.name === name)

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <h2 className="text-lg leading-[1.4] font-bold">교시표</h2>
      {!term ? (
        <p className="text-sm text-fg-muted">학기를 먼저 등록해 주세요.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="학기"
              className={inputClass}
              value={term.id}
              onChange={(e) => setTermId(Number(e.target.value))}
            >
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} 학기
                </option>
              ))}
            </select>
            <div
              role="group"
              aria-label="교시표 종류"
              className="flex overflow-hidden rounded-md border border-line-strong"
            >
              {SET_NAMES.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={n === name}
                  onClick={() => setName(n)}
                  className={cn(
                    'h-[34px] border-l border-line-strong px-4 text-[13px] first:border-l-0',
                    n === name ? 'bg-fg text-white' : 'text-fg-secondary hover:bg-subtle',
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              {set ? '시간 편집' : '시간 등록'}
            </Button>
          </div>
          <Table
            label={`${name} 교시표`}
            rows={withBreaks(set?.periods ?? [])}
            rowKey={(p) => p.name ?? p.number}
            empty={`${term.code} 학기의 ${name} 교시표가 없어요.`}
            columns={[
              {
                label: '교시',
                className: mono,
                render: (p) => (
                  <>
                    {p.name ? <span className="font-sans">{p.name}</span> : p.number}
                    {!p.name && blockOf(p.number) && (
                      <span className="ml-2 font-sans text-xs text-fg-muted">
                        {periodName(p.number)}
                      </span>
                    )}
                  </>
                ),
              },
              { label: '시작', className: mono, render: (p) => p.start_time.slice(0, 5) },
              { label: '끝', className: mono, render: (p) => p.end_time.slice(0, 5) },
            ]}
          />
          {editing && (
            <PeriodSetDialog
              term={term}
              name={name}
              set={set}
              onClose={() => setEditing(false)}
              onDone={onDone}
            />
          )}
        </>
      )}
    </section>
  )
}

type PeriodSetDialogProps = {
  term: Term
  name: string
  set?: PeriodSet
  onClose: () => void
  onDone: (text: string) => void
}

function PeriodSetDialog({ term, name, set, onClose, onDone }: PeriodSetDialogProps) {
  const save = useSave('period-sets')
  const [problem, setProblem] = useState<string | null>(null)
  const [rows, setRows] = useState<PeriodTime[]>(() =>
    Array.from({ length: MAX_PERIOD }, (_, i) => {
      const period = set?.periods.find((p) => p.number === i + 1)
      return {
        number: i + 1,
        // 서버는 08:40:00, 입력칸은 08:40
        start_time: period?.start_time.slice(0, 5) ?? '',
        end_time: period?.end_time.slice(0, 5) ?? '',
      }
    }),
  )

  function submit() {
    const found = checkPeriods(rows)
    setProblem(found)
    if (found) return
    const periods = rows.filter((r) => r.start_time)
    save.mutate(
      set
        ? { key: set.id, body: { version: set.version, periods } }
        : { body: { term_id: term.id, name, periods } },
      {
        onSuccess: () => {
          onClose()
          onDone(`${name} 교시표를 저장했어요.`)
        },
      },
    )
  }

  const time = (row: PeriodTime, key: 'start_time' | 'end_time', label: string) => (
    <input
      type="time"
      aria-label={`${row.number}교시 ${label}`}
      className={cn(inputClass, 'w-full font-mono')}
      value={row[key]}
      onChange={(e) =>
        setRows(rows.map((r) => (r.number === row.number ? { ...r, [key]: e.target.value } : r)))
      }
    />
  )

  return (
    <FormDialog
      title={`${term.code} 학기 ${name} 교시표`}
      submitLabel="저장"
      pending={save.isPending}
      error={problem ?? save.error}
      onSubmit={submit}
      onClose={onClose}
    >
      <p className="text-[13px] leading-[1.5] text-fg-secondary">
        비워 둔 교시의 수업은 이 교시표를 쓰는 날 시간표에서 빠져요. 8·9교시는 방과후1, 10·11교시는
        방과후2예요.
      </p>
      <div className="flex flex-col gap-2">
        {rows.map((row) => (
          <div key={row.number} className="grid grid-cols-[3rem_1fr_1fr] items-center gap-2">
            <span className="text-sm">{row.number}교시</span>
            {time(row, 'start_time', '시작')}
            {time(row, 'end_time', '끝')}
          </div>
        ))}
      </div>
    </FormDialog>
  )
}

type SpecialDaysProps = {
  holidays: Holiday[]
  daySchedules: DaySchedule[]
  sets: PeriodSet[]
  onEdit: (holiday: Holiday) => void
  onDone: (text: string) => void
}
type SpecialDay = { date: string; label: string; holiday: Holiday | null }

function SpecialDays({ holidays, daySchedules, sets, onEdit, onDone }: SpecialDaysProps) {
  const removeHoliday = useRemove('holidays')
  const removeSchedule = useRemove('day-schedules')
  const [deleting, setDeleting] = useState<SpecialDay | null>(null)
  const remove = deleting?.holiday ? removeHoliday : removeSchedule
  const setName = new Map(sets.map((s) => [s.id, s.name]))
  const days: SpecialDay[] = [
    ...holidays.map((h) => ({ date: h.date, label: h.name, holiday: h })),
    ...daySchedules.map((d) => ({
      date: d.date,
      label: `${setName.get(d.period_set_id) ?? '알 수 없는'} 교시표`,
      holiday: null,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date))

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <h2 className="text-lg leading-[1.4] font-bold">휴일 · 특별 일정</h2>
      <Table
        label="휴일 · 특별 일정"
        rows={days}
        rowKey={(d) => `${d.date}-${!!d.holiday}`}
        empty="등록된 휴일이 없어요."
        columns={[
          { label: '날짜', className: mono, render: (d) => dateLabel(d.date) },
          { label: '이름', render: (d) => d.label },
          {
            label: '적용',
            render: (d) =>
              d.holiday ? <Badge tone="error">종일 휴일</Badge> : <Badge>교시표 변경</Badge>,
          },
          {
            label: '관리',
            className: 'w-px',
            render: (d) => (
              <span className="flex justify-end gap-1">
                {d.holiday && (
                  <RowButton
                    aria-label={`${d.date} ${d.label} 편집`}
                    onClick={() => onEdit(d.holiday!)}
                  >
                    편집
                  </RowButton>
                )}
                <RowButton
                  aria-label={`${d.date} ${d.label} 삭제`}
                  onClick={() => {
                    removeHoliday.reset()
                    removeSchedule.reset()
                    setDeleting(d)
                  }}
                >
                  삭제
                </RowButton>
              </span>
            ),
          },
        ]}
      />
      <p className="text-xs leading-[1.5] text-fg-muted">
        우선순위: 휴일 › 교시표 변경 › 전체 변경 › 교사 › 학급 › 기본
      </p>
      {deleting && (
        <FormDialog
          title={`${dateLabel(deleting.date)} ${deleting.label} 삭제`}
          submitLabel="삭제"
          pending={remove.isPending}
          error={remove.error}
          onClose={() => setDeleting(null)}
          onSubmit={() =>
            remove.mutate(deleting.date, {
              onSuccess: () => {
                setDeleting(null)
                onDone('일정을 삭제했어요.')
              },
            })
          }
        >
          <p className="text-sm leading-[1.6] text-fg-secondary">
            그날 시간표가 기본 교시표 기준으로 다시 보여요.
          </p>
        </FormDialog>
      )}
    </section>
  )
}

type DayDialogProps = {
  /** 휴일 이름 편집. 날짜는 키라서 바꾸려면 지우고 다시 추가한다. */
  editing: Holiday | null
  terms: Term[]
  sets: PeriodSet[]
  taken: string[]
  onClose: () => void
  onDone: (text: string) => void
}

function DayDialog({ editing, terms, sets, taken, onClose, onDone }: DayDialogProps) {
  const saveHoliday = useSave('holidays')
  const saveSchedule = useSave('day-schedules')
  const [kind, setKind] = useState('holiday')
  const [date, setDate] = useState(editing?.date ?? '')
  const [name, setName] = useState(editing?.name ?? '')
  const [problem, setProblem] = useState<string | null>(null)
  const save = kind === 'holiday' ? saveHoliday : saveSchedule

  function submit() {
    const term = termOn(terms, date)
    const set = sets.find((s) => s.term_id === term?.id && s.name === kind)
    const found = !date
      ? '날짜를 입력해 주세요.'
      : !editing && taken.includes(date)
        ? '이미 등록된 날짜예요. 지우고 다시 추가해 주세요.'
        : kind === 'holiday'
          ? name.trim()
            ? null
            : '이름을 입력해 주세요.'
          : !term
            ? '이 날짜가 속한 학기가 없어요.'
            : !set
              ? `${term.code} 학기의 ${kind} 교시표를 먼저 등록해 주세요.`
              : null
    setProblem(found)
    if (found) return
    save.mutate(
      editing
        ? { key: editing.date, body: { version: editing.version, name: name.trim() } }
        : {
            body:
              kind === 'holiday' ? { date, name: name.trim() } : { date, period_set_id: set!.id },
          },
      {
        onSuccess: () => {
          onClose()
          onDone(editing ? '휴일 이름을 저장했어요.' : '일정을 추가했어요.')
        },
      },
    )
  }

  return (
    <FormDialog
      title={editing ? `${dateLabel(editing.date)} 휴일 편집` : '휴일·일정 추가'}
      submitLabel="저장"
      pending={save.isPending}
      error={problem ?? save.error}
      onSubmit={submit}
      onClose={onClose}
    >
      {!editing && (
        <>
          <FieldInput
            field={{
              name: 'kind',
              label: '적용',
              kind: 'select',
              options: [
                { value: 'holiday', label: '종일 휴일' },
                { value: '단축', label: '단축 교시표' },
                { value: '시험', label: '시험 교시표' },
              ],
            }}
            value={kind}
            onChange={(v) => setKind(String(v))}
          />
          <FieldInput
            field={{ name: 'date', label: '날짜', kind: 'date' }}
            value={date}
            onChange={(v) => setDate(String(v))}
          />
        </>
      )}
      {kind === 'holiday' && (
        <FieldInput
          field={{ name: 'name', label: '이름', placeholder: '성탄절' }}
          value={name}
          onChange={(v) => setName(String(v))}
        />
      )}
    </FormDialog>
  )
}
