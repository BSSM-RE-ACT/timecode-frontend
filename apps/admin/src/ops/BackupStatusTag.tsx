import type { OpsRunStatus } from '@timecode/api'
import { Tag } from './parts'

export function BackupStatusTag({ status }: { status?: OpsRunStatus }) {
  if (status === 'success') return <Tag tone="ok">성공</Tag>
  if (status === 'failed') return <Tag tone="error">실패</Tag>
  if (status === 'running') return <Tag tone="muted">진행 중</Tag>
  return <span className="text-fg-muted">—</span>
}
