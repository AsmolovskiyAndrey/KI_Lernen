interface ErrorMessageProps {
  message: string
  details?: string
  onRetry: () => void
  compact?: boolean
}

export function ErrorMessage({ message, details, onRetry, compact = false }: ErrorMessageProps) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center gap-2 rounded-xl border border-red-200 bg-red-50 text-center text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300 ${
        compact ? 'p-3 text-sm' : 'p-8'
      }`}
    >
      <p className="font-medium">{message}</p>
      {details && <p className="text-xs text-red-500 dark:text-red-400">{details}</p>}
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 rounded-lg bg-red-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-700"
      >
        Повторити
      </button>
    </div>
  )
}
