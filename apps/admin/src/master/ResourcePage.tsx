import { useState } from 'react'
import type { ReactNode } from 'react'
import { Button, cn } from '@timecode/ui'
import { josa } from '../josa'
import { Page } from '../layout/Page'
import { TABS } from '../layout/nav'
import {
  useList,
  useRemove,
  useSave,
  type ResourceName,
  type Resources,
  type Rollback,
} from './api'
import { FormDialog, QueryGate, RowButton, SearchInput, Table, inputClass, type Column } from './ui'
import { useToast } from './useToast'

export type FormValues = Record<string, string | boolean>

export type Field = {
  name: string
  label: string
  kind?: 'text' | 'email' | 'date' | 'checkbox' | 'select'
  required?: boolean
  placeholder?: string
  hint?: string
  options?: { value: string; label: string }[]
}

type Props<K extends ResourceName> = {
  resource: K
  title: string
  /** 버튼·문구에 쓰는 이름 (예: 교사 추가) */
  noun: string
  description: ReactNode
  columns: Column<Resources[K]>[]
  /** 검색 대상 글자 */
  searchText: (row: Resources[K]) => string
  searchPlaceholder: string
  nameOf: (row: Resources[K]) => string
  fields: (editing: Resources[K] | null) => Field[]
  toForm: (row: Resources[K] | null) => FormValues
  toBody: (values: FormValues) => Record<string, unknown>
  /** 문제가 있으면 보여 줄 문구 */
  validate?: (values: FormValues, others: Resources[K][]) => string | null
  /** 입력 칸 아래에 더 보여 줄 것. set 은 넘긴 값만 바꾼다 */
  extra?: (
    row: Resources[K] | null,
    values: FormValues,
    set: (values: FormValues) => void,
  ) => ReactNode
  /** 본문보다 먼저 저장할 것. 본문이 실패하면 돌려준 함수로 되돌린다 */
  beforeSave?: (row: Resources[K] | null, values: FormValues) => Promise<Rollback>
  deleteNote?: string
  note?: ReactNode
  /** 같이 필요한 다른 목록 */
  related?: React.ComponentProps<typeof QueryGate>['queries']
}

type Editing<T> = { row: T | null; values: FormValues }

/** 기준 데이터 한 종류의 목록·검색·추가·수정·삭제 */
export function ResourcePage<K extends Exclude<ResourceName, 'holidays' | 'day-schedules'>>(
  props: Props<K>,
) {
  const { resource, title, noun, columns, nameOf } = props
  type Row = Resources[K]
  const list = useList(resource)
  const save = useSave(resource)
  const remove = useRemove(resource)
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Editing<Row> | null>(null)
  const [deleting, setDeleting] = useState<Row | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const all: Row[] = list.data ?? []
  const word = query.trim().toLowerCase()
  const rows = word ? all.filter((r) => props.searchText(r).toLowerCase().includes(word)) : all

  function open(row: Row | null) {
    save.reset()
    setProblem(null)
    setEditing({ row, values: props.toForm(row) })
  }

  function submit() {
    if (!editing) return
    const { row } = editing
    const values = Object.fromEntries(
      Object.entries(editing.values).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]),
    )
    const blank = props.fields(row).find((f) => f.required && !values[f.name])
    const found = blank
      ? `${josa(blank.label, '을', '를')} 입력해 주세요.`
      : (props.validate?.(
          values,
          all.filter((r) => r.id !== row?.id),
        ) ?? null)
    setProblem(found)
    if (found) return
    const body = props.toBody(values)
    const before = () => props.beforeSave?.(row, values) ?? Promise.resolve(undefined)
    const input = row
      ? { key: row.id, body: { ...body, version: row.version }, before }
      : { body, before }
    save.mutate(input, {
      onSuccess: () => {
        setEditing(null)
        toast.show(
          row ? `${noun} 수정 내용을 저장했어요.` : `${josa(noun, '을', '를')} 추가했어요.`,
        )
      },
    })
  }

  const actionColumn: Column<Row> = {
    label: '관리',
    className: 'w-px',
    render: (row) => (
      <span className="flex gap-1">
        <RowButton aria-label={`${nameOf(row)} 편집`} onClick={() => open(row)}>
          편집
        </RowButton>
        <RowButton
          aria-label={`${nameOf(row)} 삭제`}
          onClick={() => {
            remove.reset()
            setDeleting(row)
          }}
        >
          삭제
        </RowButton>
      </span>
    ),
  }

  return (
    <Page
      title={title}
      description={props.description}
      tabs={TABS.master}
      actions={
        <Button size="sm" disabled={!list.data} onClick={() => open(null)}>
          {noun} 추가
        </Button>
      }
    >
      <QueryGate queries={[list, ...(props.related ?? [])]}>
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={props.searchPlaceholder}
            aria-label={props.searchPlaceholder}
          />
          <span className="font-mono text-xs text-fg-muted">
            {word ? `${rows.length} / ${all.length}` : all.length}
          </span>
        </div>
        <Table
          label={title}
          columns={[...columns, actionColumn]}
          rows={rows}
          rowKey={(r) => r.id}
          empty={word ? '검색 결과가 없어요.' : `등록된 ${josa(noun, '이', '가')} 없어요.`}
        />
        {props.note && <p className="text-xs leading-[1.5] text-fg-muted">{props.note}</p>}
      </QueryGate>

      {editing && (
        <FormDialog
          title={editing.row ? `${noun} 편집` : `${noun} 추가`}
          submitLabel="저장"
          pending={save.isPending}
          error={problem ?? save.error}
          onSubmit={submit}
          onClose={() => setEditing(null)}
        >
          {props.fields(editing.row).map((field) => (
            <FieldInput
              key={field.name}
              field={field}
              value={editing.values[field.name] ?? ''}
              onChange={(value) =>
                setEditing({ ...editing, values: { ...editing.values, [field.name]: value } })
              }
            />
          ))}
          {props.extra?.(editing.row, editing.values, (values) =>
            setEditing({ ...editing, values: { ...editing.values, ...values } }),
          )}
        </FormDialog>
      )}

      {deleting && (
        <FormDialog
          title={`${nameOf(deleting)} 삭제`}
          submitLabel="삭제"
          pending={remove.isPending}
          error={remove.error}
          onSubmit={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => {
                setDeleting(null)
                toast.show(`${josa(noun, '을', '를')} 삭제했어요.`)
              },
            })
          }
          onClose={() => setDeleting(null)}
        >
          <p className="text-sm leading-[1.6] text-fg-secondary">
            {props.deleteNote ?? '시간표에서 쓰고 있으면 삭제할 수 없어요.'}
          </p>
        </FormDialog>
      )}
      {toast.node}
    </Page>
  )
}

type FieldInputProps = {
  field: Field
  value: string | boolean
  onChange: (value: string | boolean) => void
}

export function FieldInput({ field, value, onChange }: FieldInputProps) {
  if (field.kind === 'checkbox')
    return (
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
          className="size-4 accent-brand-500"
        />
        {field.label}
      </label>
    )
  return (
    <label className="flex flex-col gap-1.5 text-[13px] leading-[1.4] text-fg-secondary">
      {field.label}
      {field.kind === 'select' ? (
        <select
          className={cn(inputClass, 'w-full')}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
        >
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          // email 형식 검사는 우리 문구로 보여 주려고 text로 받는다
          type={field.kind === 'date' ? 'date' : 'text'}
          inputMode={field.kind === 'email' ? 'email' : undefined}
          className={cn(inputClass, 'w-full')}
          value={String(value)}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {field.hint && <span className="text-xs text-fg-muted">{field.hint}</span>}
    </label>
  )
}
