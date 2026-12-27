/** 비교·바꾸기 표시. 글자(⇄)는 기기 글꼴마다 크기가 달라서 그림으로 그린다 */
export function SwapIcon() {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="M1.5 4.5h11M9.75 1.75 12.5 4.5 9.75 7.25M12.5 9.5h-11M4.25 6.75 1.5 9.5l2.75 2.75" />
    </svg>
  )
}
