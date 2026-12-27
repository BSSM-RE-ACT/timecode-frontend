import type { useSheetDrag } from '../use-sheet-drag'

export function SheetHandle(props: ReturnType<typeof useSheetDrag>['handleProps']) {
  return (
    <div
      aria-hidden="true"
      {...props}
      className="-mx-5 flex h-7 shrink-0 cursor-grab touch-none justify-center pt-2.5 select-none active:cursor-grabbing md:hidden"
    >
      <span className="h-1 w-9 rounded-full bg-line-strong" />
    </div>
  )
}
