import { X } from 'lucide-react';

export default function Modal({ title, description, onClose, children, width = 'max-w-2xl' }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
      <button
        aria-label="Close dialog"
        className="fixed inset-0 cursor-default bg-slate-950/45 backdrop-blur-[2px]"
        onClick={onClose}
        type="button"
      />
      <section
        aria-describedby={description ? 'modal-description' : undefined}
        aria-labelledby="modal-title"
        aria-modal="true"
        className={`relative my-auto max-h-[calc(100vh-2rem)] w-full ${width} overflow-y-auto rounded-2xl bg-white shadow-2xl`}
        role="dialog"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900" id="modal-title">{title}</h2>
            {description && <p className="mt-1 text-sm text-slate-500" id="modal-description">{description}</p>}
          </div>
          <button
            aria-label="Close dialog"
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            onClick={onClose}
            type="button"
          >
            <X className="h-5 w-5" />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
