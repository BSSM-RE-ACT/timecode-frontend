/** 백엔드 app/schemas/stats.py 와 같은 모양 */
export type TeacherHours = {
  teacher_id: number
  name: string
  /** 기본 시간표 시수 */
  base: number
  /** 변경까지 반영한 실제 시수 */
  actual: number
  /** 다른 교사 대신 보강한 시수 */
  substituted: number
  /** 다른 교사가 대신 보강해 준 시수 */
  covered: number
  /** 휴강·행사로 빠진 시수 */
  cancelled: number
  /** 방과후 시수. 위 값들은 모두 정규 수업만 센다. 한 묶음이 2시간 */
  afterschool: number
}
export type HoursRead = { date_from: string; date_to: string; teachers: TeacherHours[] }
