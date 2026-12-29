import type { Staff, StaffBody, StaffKind } from './staffApi'
import { checkSchoolEmail } from './validate'

export type StaffFilter = 'all' | StaffKind

export const blankForm = { name: '', email: '', kind: 'teacher' as StaffKind, subjects: '' }

export function filterStaff(all: Staff[], kind: StaffFilter, query: string): Staff[] {
  const word = query.trim().toLowerCase()
  return all.filter(
    (p) =>
      (kind === 'all' || p.kind === kind) &&
      [p.name, p.email ?? '', ...p.subjects].some((text) => text.toLowerCase().includes(word)),
  )
}

export function toStaffBody(form: typeof blankForm): StaffBody {
  const subjects = form.subjects.split(',').map((s) => s.trim())
  return {
    name: form.name.trim(),
    email: form.email.trim().toLowerCase() || null,
    kind: form.kind,
    subjects: form.kind === 'teacher' ? [...new Set(subjects.filter(Boolean))] : [],
  }
}

/** 문제가 있으면 보여 줄 문구. 중복은 서버가 알려 준다. */
export function checkStaff(body: StaffBody, before: Staff | null): string | null {
  if (!body.name) return '이름을 입력해 주세요.'
  if (body.email === null)
    return body.kind === 'staff' ? '직원은 학교 이메일을 입력해 주세요.' : null
  // 엑셀로 들어온 다른 도메인의 이메일도 그대로면 이름·과목은 고칠 수 있다
  return body.email === before?.email?.toLowerCase() ? null : checkSchoolEmail(body.email)
}
