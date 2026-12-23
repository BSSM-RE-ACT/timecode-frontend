import { useState } from 'react'

export const FONT_SIZES = [
  { key: 'small', label: '작게', zoom: 0.9 },
  { key: 'normal', label: '보통', zoom: 1 },
  { key: 'large', label: '크게', zoom: 1.15 },
] as const
export type FontSize = (typeof FONT_SIZES)[number]['key']

const KEY = 'timecode:admin-font-size'
const find = (key: string | null) => FONT_SIZES.find((s) => s.key === key) ?? FONT_SIZES[1]

/** 본문 글자 크기. 기기에 저장한다. */
export function useFontSize() {
  const [size, setSize] = useState(() => find(localStorage.getItem(KEY)))
  return {
    size: size.key as FontSize,
    zoom: size.zoom,
    onChange: (key: FontSize) => {
      localStorage.setItem(KEY, key)
      setSize(find(key))
    },
  }
}
