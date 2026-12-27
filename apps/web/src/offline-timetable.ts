import type { Lesson, LessonDay } from './lesson-days'
import { parseWeek } from './weekly-date'

const KEY = 'timecode.last-week.v1'
type Snapshot = { label: string; week: string; updatedAt: number; days: LessonDay[] }

// 선생님 탭에서는 로그인 여부에 따라 실명이 올 수 있으므로 이름을 그대로 저장하지 않는다.
export function offlineTeacherLabel(name: string) {
  const chars = Array.from(name.trim())
  if (chars.length < 3) return '선생님'
  return chars[0] + '○'.repeat(chars.length - 2) + chars.at(-1) + ' 선생님'
}

export function saveLastWeek(snapshot: Snapshot) {
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot))
  } catch {
    // 저장 공간이 없거나 차단돼도 온라인 시간표는 계속 사용할 수 있다.
  }
}

function isLesson(item: Lesson) {
  return (
    item &&
    Number.isSafeInteger(item.period) &&
    item.period > 0 &&
    typeof item.subject === 'string' &&
    typeof item.group === 'string' &&
    typeof item.room === 'string' &&
    ['normal', 'changed', 'cancelled', 'event'].includes(item.status)
  )
}

export function loadLastWeek(): Snapshot | null {
  try {
    const snapshot = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Snapshot | null
    if (
      !snapshot ||
      typeof snapshot.label !== 'string' ||
      typeof snapshot.week !== 'string' ||
      parseWeek(snapshot.week) !== snapshot.week ||
      !Number.isSafeInteger(snapshot.updatedAt) ||
      !Number.isFinite(new Date(snapshot.updatedAt).getTime()) ||
      !Array.isArray(snapshot.days)
    )
      return null
    const start = Date.parse(snapshot.week)
    for (const day of snapshot.days) {
      const offset = (Date.parse(day.date) - start) / 86400000
      if (
        typeof day.date !== 'string' ||
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset > 6 ||
        (day.holiday !== undefined && typeof day.holiday !== 'string') ||
        !Array.isArray(day.lessons) ||
        !day.lessons.every(isLesson)
      )
        return null
    }
    return snapshot
  } catch {
    return null
  }
}
