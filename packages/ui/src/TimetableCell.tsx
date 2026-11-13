import { cn } from './cn'

export type SlotView = {
  subject: string
  teacher?: string
  room?: string
}

type Props = SlotView & {
  changed?: boolean
  original?: SlotView
}

/** 시간표 한 칸. 바뀐 칸은 강조하고 원래 수업을 함께 표시한다 (예: 영어 → 국어). */
export function TimetableCell({ subject, teacher, room, changed, original }: Props) {
  return (
    <div
      className={cn(
        'rounded-cell border p-2 text-sm',
        changed ? 'border-changed bg-changed-bg' : 'border-gray-200 bg-white',
      )}
    >
      <div className="font-semibold">
        {changed && original && (
          <span className="text-gray-400 line-through">{original.subject} → </span>
        )}
        {subject}
      </div>
      {(teacher || room) && (
        <div className="text-xs text-gray-500">{[teacher, room].filter(Boolean).join(' · ')}</div>
      )}
    </div>
  )
}
