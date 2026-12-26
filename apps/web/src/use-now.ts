import { useEffect, useState } from 'react'
import type { Now } from './timetable-grid'

function readNow(): Now {
  const [date = '', time = ''] = new Date()
    .toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' })
    .split(' ')
  return { date, time: time.slice(0, 5) }
}

/** 한국 시간의 오늘 날짜와 지금 시각(HH:MM) */
export function useNow() {
  const [now, setNow] = useState(readNow)
  useEffect(() => {
    const timer = setInterval(() => {
      const next = readNow()
      setNow((previous) =>
        previous.date === next.date && previous.time === next.time ? previous : next,
      )
    }, 10_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
