import { describe, expect, it } from 'vitest'
import type { Staff } from './staffApi'
import { blankForm, checkStaff, filterStaff, toStaffBody } from './staffForm'

const person = (change: Partial<Staff>): Staff => ({
  key: 't1',
  teacher_id: 1,
  roster_id: null,
  teacher_version: 1,
  roster_version: null,
  name: '김민준',
  email: null,
  kind: 'teacher',
  subjects: ['국어'],
  level: 'none',
  root: false,
  logged_in: false,
  last_login_at: null,
  ...change,
})

describe('교직원 폼', () => {
  it('이메일을 비우면 null, 과목은 쉼표로 나눈다', () => {
    const form = { ...blankForm, name: ' 김민준 ', email: ' ', subjects: '국어, 문학,,국어' }
    expect(toStaffBody(form)).toEqual({
      name: '김민준',
      email: null,
      kind: 'teacher',
      subjects: ['국어', '문학'],
    })
    expect(toStaffBody({ ...form, kind: 'staff' }).subjects).toEqual([])
  })

  it('교사는 이메일 없이 저장할 수 있고 직원은 필수다', () => {
    const body = { name: '김민준', email: null, subjects: [] }
    expect(checkStaff({ ...body, kind: 'teacher' }, null)).toBeNull()
    expect(checkStaff({ ...body, kind: 'staff' }, null)).toMatch('이메일')
    expect(checkStaff({ ...body, name: '', kind: 'teacher' }, null)).toMatch('이름')
  })

  it('이메일을 바꿀 때만 학교 계정인지 본다', () => {
    const body = { name: '김', email: 'a@old.kr', kind: 'teacher' as const, subjects: [] }
    expect(checkStaff(body, null)).not.toBeNull()
    expect(checkStaff(body, person({ email: 'A@old.kr' }))).toBeNull()
  })

  it('구분과 검색어로 거른다', () => {
    const office = person({ key: 'r2', name: '문가람', kind: 'staff', subjects: [], email: 'o@x' })
    const all = [person({}), office]
    expect(filterStaff(all, 'all', '')).toEqual(all)
    expect(filterStaff(all, 'staff', '')).toEqual([office])
    expect(filterStaff(all, 'all', '국어')).toEqual([all[0]])
    expect(filterStaff(all, 'teacher', '문가람')).toEqual([])
  })
})
