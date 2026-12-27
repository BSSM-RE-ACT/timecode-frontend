/** 수업을 고른 뒤 칸의 모습. 표와 색 설명이 같이 쓴다 */
export const LOOK = {
  /** 고른 수업 */
  source: 'bg-fg text-white',
  /** 바로 바꿀 수 있는 칸 */
  open: 'bg-brand-500/15',
  /** 다른 수업도 함께 움직이는 칸 */
  wide: 'bg-canvas outline-1 -outline-offset-1 outline-brand-500 outline-dashed',
  /** 바뀐 뒤 모습에서 다른 수업이 들어온 칸 */
  moved: 'bg-brand-50 outline-2 -outline-offset-2 outline-brand-500',
  /** 바꿀 수 없는 칸 */
  dim: 'bg-line text-fg-muted',
}
export type Look = keyof typeof LOOK
