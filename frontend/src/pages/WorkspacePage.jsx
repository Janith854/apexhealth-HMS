import { ArrowUpRight, CheckCircle2 } from 'lucide-react';

export default function WorkspacePage({ title, description }) {
  return (
    <section className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm shadow-slate-900/[0.02] sm:px-12 sm:py-16">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
        <CheckCircle2 aria-hidden="true" className="h-7 w-7" />
      </span>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Workspace ready</p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{title}</h2>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-500">{description}</p>
      <div className="mx-auto mt-8 inline-flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs font-medium text-slate-500">
        This section is ready for its feature workflow.
        <ArrowUpRight aria-hidden="true" className="h-4 w-4 text-teal-700" />
      </div>
    </section>
  );
}
