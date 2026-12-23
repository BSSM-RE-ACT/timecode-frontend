import { useEffect, useRef, useState } from 'react'
import { Button, Tabs, cn, tabClassName } from '@timecode/ui'
import { columnIndex, type PreviewSheet, type Violation } from './workbook'

/** id: 같은 행을 다시 눌러도 새로 이동하도록 누를 때마다 바뀌는 값 */
export type Focus = { id: number; sheet: string; row: number | null }

type Props = {
  sheets: PreviewSheet[]
  violations: Violation[]
  /** 위반 목록에서 고른 위치. 바뀌면 key로 다시 만들어 그 행을 보여 준다. */
  focus: Focus | null
}

const PAGE = 100

/** 파일 내용을 시트별로 보여 주고 위반 칸을 표시한다 */
export function SheetPreview({ sheets, violations, focus }: Props) {
  const [name, setName] = useState(focus?.sheet ?? sheets[0]?.name)
  const [limit, setLimit] = useState(PAGE)
  const target = useRef<HTMLTableRowElement>(null)
  useEffect(() => {
    target.current?.scrollIntoView({ block: 'center' })
  }, [])

  const sheet = sheets.find((s) => s.name === name) ?? sheets[0]
  if (!sheet) return null
  const focusRow = focus?.sheet === sheet.name ? focus.row : null
  const shown = Math.max(limit, sheet.rows.findIndex((r) => r.number === focusRow) + 1)
  const mine = violations.filter((v) => v.sheet === sheet.name)
  const messages = new Map<string, string>()
  for (const v of mine) {
    const letters = v.cell?.match(/^[A-Z]+/)?.[0]
    if (letters) messages.set(`${v.row}-${columnIndex(letters)}`, v.message)
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg leading-[1.4] font-bold">미리보기</h2>
      <Tabs>
        {sheets.map((s) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={s.name === sheet.name}
            className={tabClassName(s.name === sheet.name)}
            onClick={() => {
              setName(s.name)
              setLimit(PAGE)
            }}
          >
            {s.name} <span className="font-mono text-xs">{s.rows.length}</span>
          </button>
        ))}
      </Tabs>
      <div className="max-h-[480px] overflow-auto">
        <table className="w-full text-left text-sm" aria-label={`${sheet.name} 시트 미리보기`}>
          <thead className="sticky top-0 bg-canvas text-[13px] text-fg-muted">
            <tr>
              {['행', ...sheet.headers].map((h) => (
                <th
                  key={h}
                  scope="col"
                  className="border-b border-line-strong py-2 pr-4 font-normal whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.slice(0, shown).map((row) => (
              <tr
                key={row.number}
                ref={row.number === focusRow ? target : undefined}
                className={cn('border-b border-line', row.number === focusRow && 'bg-subtle')}
              >
                <td className="py-2 pr-4 font-mono text-xs text-fg-muted">{row.number}</td>
                {row.cells.map((cell, i) => {
                  const message = messages.get(`${row.number}-${i}`)
                  return (
                    <td
                      key={sheet.headers[i]}
                      title={message}
                      className={cn(
                        'py-2 pr-4 whitespace-nowrap',
                        message && 'font-medium text-cancel-fg underline decoration-dotted',
                      )}
                    >
                      {cell || (message ? '(비어 있음)' : '')}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown < sheet.rows.length && (
        <Button
          variant="secondary"
          size="sm"
          className="self-center"
          onClick={() => setLimit(shown + PAGE * 5)}
        >
          더 보기 ({shown} / {sheet.rows.length})
        </Button>
      )}
    </section>
  )
}
