import { useState } from 'react'
import { cn } from '@timecode/ui'

type Props = {
  busy: boolean
  onChoose: (file: File) => void
  busyText?: string
  hint?: string
}

export function FilePicker({
  busy,
  onChoose,
  busyText = '파일을 읽는 중…',
  hint = '.xlsx · 5MB 이하 · 필요한 시트만 채워도 돼요',
}: Props) {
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
        {busy ? busyText : '엑셀 파일을 끌어다 놓거나 눌러서 고르세요'}
      </span>
      <span className="text-xs text-fg-muted">{hint}</span>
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
