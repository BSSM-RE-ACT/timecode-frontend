import { hideSnackbar, useSnackbar } from './snackbarStore'

/** AdminLayout 에 한 번만 둔다. 띄울 때는 showSnackbar() */
export function Snackbar() {
  const snack = useSnackbar()
  return (
    <div
      role="status"
      className="fixed right-4 bottom-4 left-4 z-50 md:right-6 md:bottom-6 md:left-auto print:hidden"
    >
      {snack && (
        <div className="flex min-h-11 items-center justify-between gap-6 rounded-md bg-fg px-4 py-2.5 text-sm leading-[1.5] text-white shadow-lg md:w-[360px]">
          <span className="min-w-0">{snack.message}</span>
          {snack.action && (
            <button
              type="button"
              className="shrink-0 font-medium"
              onClick={() => {
                snack.action?.run()
                hideSnackbar()
              }}
            >
              {snack.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
