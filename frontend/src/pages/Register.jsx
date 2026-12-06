import { useState } from 'react';
import { Activity, ArrowRight, LoaderCircle, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

export default function Register() {
  const { register, loading, user } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (user) return <Navigate to="/dashboard" replace />;

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      await register({ name: name.trim(), email: email.trim(), password });
      navigate('/dashboard', { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Unable to create your account.');
    }
  };

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1fr_0.92fr]">
      <section className="relative hidden overflow-hidden bg-[#073b3a] px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute -right-32 -top-32 h-[440px] w-[440px] rounded-full border border-white/10" />
        <div className="absolute -right-12 -top-12 h-[280px] w-[280px] rounded-full border border-white/10" />
        <Link className="relative flex w-fit items-center gap-3" to="/register">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10">
            <Activity aria-hidden="true" className="h-6 w-6 text-teal-200" />
          </span>
          <span className="text-lg font-bold tracking-tight">ApexHealth</span>
        </Link>
        <div className="relative max-w-xl pb-16">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.22em] text-teal-200">Your care, in one place</p>
          <h1 className="text-4xl font-semibold leading-[1.14] tracking-tight xl:text-5xl">
            A more connected experience for your health.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-teal-50/75">
            Create a patient account to manage appointments and keep your care journey organized.
          </p>
        </div>
        <p className="relative text-xs text-teal-50/50">© {new Date().getFullYear()} ApexHealth</p>
      </section>

      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px]">
          <Link className="mb-10 flex w-fit items-center gap-2.5 lg:hidden" to="/register">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Activity aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="text-base font-bold tracking-tight text-slate-900">ApexHealth</span>
          </Link>
          <div className="mb-8">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Get started</p>
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900">Create your account</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Register as a patient to manage your appointments and records.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
              {error}
            </div>
          )}

          <form className="space-y-5" onSubmit={submit}>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">Full name</span>
              <span className="relative block">
                <UserRound aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                <input
                  autoComplete="name"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your full name"
                  required
                  type="text"
                  value={name}
                />
              </span>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">Email address</span>
              <span className="relative block">
                <Mail aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                <input
                  autoComplete="email"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  required
                  type="email"
                  value={email}
                />
              </span>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">Password</span>
              <span className="relative block">
                <LockKeyhole aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                <input
                  autoComplete="new-password"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
                  minLength={8}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  required
                  type="password"
                  value={password}
                />
              </span>
              <span className="mt-2 block text-xs text-slate-400">Use at least 8 characters.</span>
            </label>

            <button
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus:ring-4 focus:ring-teal-700/20 disabled:cursor-not-allowed disabled:opacity-70"
              disabled={loading}
              type="submit"
            >
              {loading ? <LoaderCircle aria-label="Creating account" className="h-5 w-5 animate-spin" /> : <>Create patient account <ArrowRight aria-hidden="true" className="h-4 w-4" /></>}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-slate-500">
            Already have an account?{' '}
            <Link className="font-semibold text-teal-700 hover:text-teal-900" to="/login">
              Sign in
            </Link>
          </p>
          <p className="mt-10 text-center text-xs leading-5 text-slate-400">
            By registering, you agree to keep your account credentials private.
          </p>
        </div>
      </section>
    </main>
  );
}
