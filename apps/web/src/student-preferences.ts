export const GRADES = [1, 2, 3] as const
export const CLASSES = [1, 2, 3, 4] as const

export type Grade = (typeof GRADES)[number]
export type ClassNumber = (typeof CLASSES)[number]

export type StudentClass = {
  grade: Grade
  classNumber: ClassNumber
}

export type StudentPreferences = {
  selectedClass: StudentClass | null
  showChanged: boolean
}

const STORAGE_KEY = 'timecode.student-preferences'

export function formatClass(selectedClass: StudentClass | null) {
  return selectedClass ? `${selectedClass.grade}학년 ${selectedClass.classNumber}반` : '반 고르기'
}

export function loadPreferences(): StudentPreferences {
  const defaults: StudentPreferences = { selectedClass: null, showChanged: true }

  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (!value) return defaults

    const stored = JSON.parse(value) as Partial<StudentPreferences> | null
    const selected = stored?.selectedClass
    const validClass =
      selected && GRADES.includes(selected.grade) && CLASSES.includes(selected.classNumber)

    return {
      selectedClass: validClass ? selected : null,
      showChanged:
        typeof stored?.showChanged === 'boolean' ? stored.showChanged : defaults.showChanged,
    }
  } catch {
    return defaults
  }
}

export function savePreferences(preferences: StudentPreferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
  } catch {
    // 브라우저 저장소를 사용할 수 없어도 현재 화면에서 학급 선택은 유지한다.
  }
}
