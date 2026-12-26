import type { CourseRead } from '@timecode/api'
import { expect, it } from 'vitest'
import { pruneCourses, sessionLabel, toggleCourse } from './afterschool'

const course = (id: number, times: [number, 1 | 2][], until: string | null = '2027-02-10') =>
  ({
    id,
    term_id: 1,
    name: `강좌${id}`,
    grade: null,
    revision: '',
    sessions: times.map(([weekday, block]) => ({
      weekday,
      block,
      effective_from: '2026-09-01',
      effective_to: until,
      teachers: [],
      room: null,
    })),
  }) satisfies CourseRead

const robot = course(1, [[1, 1], [3, 1]]) // prettier-ignore
const coding = course(2, [[3, 1]])
const guitar = course(3, [[3, 2]])
const all = [robot, coding, guitar]

it('같은 요일·시간에는 하나만 고를 수 있다', () => {
  expect(toggleCourse([], robot, all)).toEqual({ ids: [1], dropped: [] })
  expect(toggleCourse([1], guitar, all)).toEqual({ ids: [1, 3], dropped: [] })
  expect(toggleCourse([1, 3], coding, all)).toEqual({ ids: [3, 2], dropped: ['강좌1'] })
  expect(toggleCourse([1, 3], robot, all)).toEqual({ ids: [3], dropped: [] })
})

it('없어지거나 끝난 강좌는 저장한 목록에서 빠진다', () => {
  const saved = { termId: 1, ids: [1, 2] }
  expect(pruneCourses(saved, all, '2026-12-26')).toBe(saved)
  expect(pruneCourses(saved, [coding], '2026-12-26')).toEqual({ termId: 1, ids: [2] })
  expect(pruneCourses(saved, all, '2027-03-02')).toBeNull()
})

it('같은 시간끼리 요일을 묶어 보여 준다', () => {
  expect(sessionLabel(course(4, [[3, 1], [1, 1], [4, 2]]))).toBe('월·수 방과후1, 목 방과후2') // prettier-ignore
})
