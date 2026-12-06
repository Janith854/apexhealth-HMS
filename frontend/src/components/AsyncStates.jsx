import { AlertCircle, LoaderCircle, SearchX } from 'lucide-react';

export function LoadingState({ label = 'Loading', className = '' }) {
  return (
    <div aria-live="polite" className={`flex items-center justify-center gap-2 py-12 text-sm text-slate-500 ${className}`}>
      <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin text-teal-700" />
      {label}…
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="flex flex-col items-center px-5 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        <SearchX aria-hidden="true" className="h-5 w-5" />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
      <span className="flex items-center gap-2">
        <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
        {message}
      </span>
      {onRetry && (
        <button className="font-semibold underline underline-offset-2" onClick={onRetry} type="button">
          Try again
        </button>
      )}
    </div>
  );
}
