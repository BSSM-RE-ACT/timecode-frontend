import { Button } from '@timecode/ui'
import { RowButton, Table } from '../master/ui'
import { columnLabel, violationsCsv, type Violation } from './workbook'

type Props = { violations: Violation[]; onSelect: (v: Violation) => void }

export function ViolationList({ violations, onSelect }: Props) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="text-lg leading-[1.4] font-bold">위반 목록</h2>
        <Button variant="ghost" size="sm" onClick={() => download(violations)}>
          CSV로 내보내기
        </Button>
      </div>
      <div className="max-h-[420px] overflow-y-auto">
        <Table
          label="위반 목록"
          rows={violations.map((v, index) => ({ ...v, index }))}
          rowKey={(v) => v.index}
          empty="위반이 없어요."
          columns={[
            { label: '시트', render: (v) => v.sheet },
            {
              label: '행',
              className: 'font-mono text-[13px] text-fg-secondary',
              render: (v) => v.row ?? '—',
            },
            { label: '열', render: (v) => columnLabel(v) },
            {
              label: '내용',
              className: 'w-full min-w-60 whitespace-normal',
              render: (v) => v.message,
            },
            {
              label: '위치',
              render: (v) =>
                v.row !== null && <RowButton onClick={() => onSelect(v)}>보기</RowButton>,
            },
          ]}
        />
      </div>
    </section>
  )
}

function download(violations: Violation[]) {
  const url = URL.createObjectURL(new Blob([violationsCsv(violations)], { type: 'text/csv' }))
  const link = document.createElement('a')
  link.href = url
  link.download = '업로드_위반목록.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url))
}
