import { useState } from 'react'
import { Link } from 'react-router'
import { AlertBanner, Button, cn } from '@timecode/ui'
import { errorText } from '../http'
import { Page } from '../layout/Page'
import { useList } from '../master/api'
import { FormDialog, inputClass } from '../master/ui'
import { SheetPreview, type Focus } from './SheetPreview'
import { ViolationList } from './ViolationList'
import { ViolationError, useCommit, useDryRun, type Committed } from './api'
import { MAX_FILE_BYTES, startDates, termChoices, toPreview, type PreviewSheet } from './workbook'

type Draft = { file: File; sheets: PreviewSheet[] }

const STEPS = ['파일 선택', '미리보기·검증', '저장']
const TEMPLATE = '/bssm-timetable-template.xlsx'

export function UploadPage() {
  const terms = useList('terms')
  const dryRun = useDryRun()
  const commit = useCommit()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [termCode, setTermCode] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [focus, setFocus] = useState<Focus | null>(null)

  const choices = draft ? termChoices(draft.sheets, terms.data?.map((t) => t.code) ?? []) : []
  const needsTerm = choices.length > 0 && !termCode
  const rejected = commit.error instanceof ViolationError ? commit.error : null
  const violations = rejected?.violations ?? dryRun.data?.violations ?? []
  const revision = commit.error ? null : (dryRun.data?.revision ?? null)
  const step = commit.data ? 2 : draft ? 1 : 0

  function reset() {
    setDraft(null)
    setTermCode(null)
    setFileError(null)
    setFocus(null)
    dryRun.reset()
    commit.reset()
  }

  async function choose(picked: File) {
    reset()
    if (!picked.name.toLowerCase().endsWith('.xlsx'))
      return setFileError('엑셀 파일(.xlsx)만 올릴 수 있어요.')
    if (picked.size > MAX_FILE_BYTES) return setFileError('5MB 이하 파일만 올릴 수 있어요.')
    setReading(true)
    try {
      // 고른 뒤 원본을 고쳐도 미리본 내용 그대로 저장되도록 복사해 둔다
      const file = new File([await picked.arrayBuffer()], picked.name, { type: picked.type })
      const { default: readExcel } = await import('read-excel-file/browser')
      const sheets = toPreview(await readExcel(file))
      if (sheets.length === 0)
        return setFileError('양식에 맞는 시트나 입력한 행이 없어요. 양식을 내려받아 채워 주세요.')
      setDraft({ file, sheets })
      if (termChoices(sheets, terms.data?.map((t) => t.code) ?? []).length === 0)
        dryRun.mutate({ file, termCode: null })
    } catch {
      setFileError('파일을 읽지 못했어요. 엑셀에서 다시 저장한 뒤 올려 주세요.')
    } finally {
      setReading(false)
    }
  }

  function check(code = termCode) {
    if (!draft) return
    commit.reset()
    dryRun.mutate({ file: draft.file, termCode: code })
  }

  return (
    <Page
      title="엑셀 업로드"
      description="저장 전에 미리보기와 위반 목록을 확인해요."
      actions={
        <a
          href={TEMPLATE}
          download="BSSM_시간표_업로드양식.xlsx"
          className="inline-flex h-8 items-center rounded-md border border-line-strong px-2.5 text-[13px] font-medium text-fg hover:bg-subtle"
        >
          양식 내려받기
        </a>
      }
    >
      <ol className="flex gap-6 text-sm">
        {STEPS.map((label, i) => (
          <li
            key={label}
            aria-current={i === step ? 'step' : undefined}
            className={i === step ? 'font-medium text-fg' : 'text-fg-muted'}
          >
            <span className="mr-2 font-mono">{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      {commit.data ? (
        <Done result={commit.data} onReset={reset} />
      ) : !draft ? (
        <>
          <FilePicker busy={reading} onChoose={(f) => void choose(f)} />
          {fileError && (
            <AlertBanner tone="error" label="오류">
              {fileError}
            </AlertBanner>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="truncate text-sm font-medium text-fg">{draft.file.name}</p>
              <p className="text-xs text-fg-muted">{summary(draft.sheets)}</p>
            </div>
            <Button variant="ghost" size="sm" disabled={commit.isPending} onClick={reset}>
              다른 파일
            </Button>
          </div>

          {choices.length > 0 && (
            <label className="flex flex-wrap items-center gap-3 text-sm text-fg-secondary">
              교시 시트가 속할 학기
              <select
                className={inputClass}
                value={termCode ?? ''}
                disabled={dryRun.isPending || commit.isPending}
                onChange={(e) => {
                  setTermCode(e.target.value)
                  check(e.target.value)
                }}
              >
                <option value="" disabled>
                  학기 선택
                </option>
                {choices.map((code) => (
                  <option key={code}>{code}</option>
                ))}
              </select>
            </label>
          )}

          <CheckResult
            needsTerm={needsTerm}
            pending={dryRun.isPending}
            error={dryRun.error ?? (rejected ? null : commit.error)}
            stale={rejected?.status === 409}
            count={violations.length}
            passed={!!revision && violations.length === 0}
            onRetry={() => check()}
          />
          {violations.length > 0 && rejected?.status !== 409 && (
            <ViolationList
              violations={violations}
              onSelect={(v) =>
                setFocus((f) => ({ id: (f?.id ?? 0) + 1, sheet: v.sheet, row: v.row }))
              }
            />
          )}
          <SheetPreview
            key={focus?.id}
            sheets={draft.sheets}
            violations={violations}
            focus={focus}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={commit.isPending} onClick={reset}>
              다시 올리기
            </Button>
            <Button
              disabled={!revision || violations.length > 0 || dryRun.isPending}
              onClick={() => setConfirming(true)}
            >
              저장
            </Button>
          </div>
        </>
      )}

      {confirming && draft && revision && (
        <FormDialog
          title="이 내용으로 저장할까요?"
          submitLabel="저장"
          pending={commit.isPending}
          onClose={() => setConfirming(false)}
          onSubmit={() =>
            commit.mutate(
              { file: draft.file, termCode, revision },
              { onSettled: () => setConfirming(false) },
            )
          }
        >
          <ConfirmText sheets={draft.sheets} />
        </FormDialog>
      )}
    </Page>
  )
}

const rowTotal = (sheets: PreviewSheet[]) => sheets.reduce((n, s) => n + s.rows.length, 0)

function summary(sheets: PreviewSheet[]) {
  const dates = startDates(sheets)
  return [
    `시트 ${sheets.length}`,
    `${rowTotal(sheets).toLocaleString()}행`,
    dates.length > 0 && `적용 시작 ${dates.join(', ')}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

function ConfirmText({ sheets }: { sheets: PreviewSheet[] }) {
  const dates = startDates(sheets)
  return (
    <div className="flex flex-col gap-2 text-sm leading-[1.6] text-fg-secondary">
      <p>{sheets.map((s) => `${s.name} ${s.rows.length}행`).join(', ')}을 저장해요.</p>
      {dates.length > 0 && (
        <p>
          파일에 있는 학급은 {dates.join(', ')}부터 기존 기본 시간표가 새 시간표로 바뀌어요. 그 전
          날짜는 그대로예요.
        </p>
      )}
      {sheets.some((s) => s.name !== '기본시간표') && (
        <p>기준 데이터는 추가하거나 고치기만 하고, 파일에 없는 항목을 지우지는 않아요.</p>
      )}
    </div>
  )
}

type CheckResultProps = {
  needsTerm: boolean
  pending: boolean
  error: unknown
  stale: boolean
  count: number
  passed: boolean
  onRetry: () => void
}

function CheckResult(props: CheckResultProps) {
  const retry = (
    <button type="button" onClick={props.onRetry}>
      다시 검증
    </button>
  )
  if (props.needsTerm)
    return <AlertBanner label="확인">교시 시트가 속할 학기를 고르면 검증을 시작해요.</AlertBanner>
  if (props.pending) return <AlertBanner label="검증">검증하는 중…</AlertBanner>
  if (props.error)
    return (
      <AlertBanner tone="error" label="오류" action={retry}>
        {errorText(props.error)}
      </AlertBanner>
    )
  if (props.stale)
    return (
      <AlertBanner tone="changed" label="확인" action={retry}>
        검증한 뒤에 데이터가 바뀌었어요. 저장하지 않았으니 다시 검증해 주세요.
      </AlertBanner>
    )
  if (props.count > 0)
    return (
      <AlertBanner tone="error" label="오류">
        오류 {props.count}건을 고쳐야 저장할 수 있어요.
      </AlertBanner>
    )
  if (props.passed)
    return (
      <AlertBanner label="통과">오류가 없어요. 아래 내용을 확인하고 저장해 주세요.</AlertBanner>
    )
  return null
}

function FilePicker({ busy, onChoose }: { busy: boolean; onChoose: (file: File) => void }) {
  const [over, setOver] = useState(false)
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const file = e.dataTransfer.files[0]
        if (file && !busy) onChoose(file)
      }}
      className={cn(
        'flex h-64 cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed px-4 text-center focus-within:border-brand-500',
        over ? 'border-brand-500 bg-brand-50' : 'border-line-strong hover:bg-subtle',
      )}
    >
      <span className="text-sm font-medium text-fg">
        {busy ? '파일을 읽는 중…' : '엑셀 파일을 끌어다 놓거나 눌러서 고르세요'}
      </span>
      <span className="text-xs text-fg-muted">.xlsx · 5MB 이하 · 필요한 시트만 채워도 돼요</span>
      <input
        type="file"
        accept=".xlsx"
        aria-label="엑셀 파일"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0]
          // 같은 파일을 고쳐서 다시 골라도 change가 일어나게 비운다
          e.target.value = ''
          if (file) onChoose(file)
        }}
      />
    </label>
  )
}

function Done({ result, onReset }: { result: Committed; onReset: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      <AlertBanner label="완료">
        {Object.entries(result.row_counts)
          .map(([sheet, count]) => `${sheet} ${count.toLocaleString()}행`)
          .join(', ')}
        을 저장했어요.
      </AlertBanner>
      <div className="flex flex-wrap gap-4 text-sm text-brand-500">
        <Link to="/timetable" className="hover:underline">
          시간표 보기
        </Link>
        <Link to="/master" className="hover:underline">
          기준 데이터 보기
        </Link>
        <button type="button" className="hover:underline" onClick={onReset}>
          다른 파일 올리기
        </button>
      </div>
    </div>
  )
}
