'use client';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, Mail, ArrowRight, ShieldCheck, Eye, EyeOff, Info } from 'lucide-react';
import { AthenaMark } from '@/components/shell/Logo';
import { useAthena } from '@/lib/store';

type MeResponse = { user: unknown; configured: boolean; publicDemo?: boolean; demoAccounts: { email: string; role: string }[]; demoPassword: string | null };

export default function LoginPage() {
  const setUser = useAthena((s) => s.setUser);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<MeResponse | null>(null);

  const next = () => {
    const n = new URLSearchParams(window.location.search).get('next') || '/';
    // Open-redirect defence: resolve the value against our own origin and only
    // follow it if it stays on this site. Browsers treat "\" like "/", so a
    // prefix check alone would let "/\evil.com" through.
    if (!n.startsWith('/') || n.includes('\\')) return '/';
    try {
      const url = new URL(n, window.location.origin);
      return url.origin === window.location.origin ? url.pathname + url.search + url.hash : '/';
    } catch {
      return '/';
    }
  };

  useEffect(() => {
    fetch('/api/auth/me').then((r) => r.json()).then((d: MeResponse) => {
      if (d.user) window.location.replace(next());
      setMeta(d);
    });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sign-in failed');
      setUser(data.user);
      window.location.replace(next());
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const fill = (addr: string) => { setEmail(addr); setPassword(meta?.demoPassword ?? ''); };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between p-12 border-r border-white/[0.06]">
        <div className="flex items-center gap-3">
          <AthenaMark size={34} />
          <div>
            <div className="text-white font-semibold text-[16px]">Athena<span className="text-amber-400">-X</span></div>
            <div className="text-[12px] text-zinc-500">Reliability OS</div>
          </div>
        </div>
        <div className="max-w-md">
          <h1 className="text-4xl font-semibold text-white leading-tight tracking-tight">Find the root cause before the pager finishes ringing.</h1>
          <p className="text-zinc-400 mt-4 text-[15px] leading-relaxed">A live digital twin of your cluster, an AI supervisor that investigates incidents with real tools, and a policy gate that keeps every fix inside safe limits.</p>
          <ul className="mt-8 space-y-3 text-[14px] text-zinc-300">
            {['Role-based access for viewers, operators and admins', 'Every AI action is checked against policy before it is proposed', 'Sessions are signed, httpOnly and expire after 8 hours'].map((t) => (
              <li key={t} className="flex gap-2.5"><ShieldCheck size={17} className="text-emerald-400 shrink-0 mt-0.5" />{t}</li>
            ))}
          </ul>
        </div>
        <div className="text-[12px] text-zinc-600">© {new Date().getFullYear()} Athena-X</div>
      </div>

      <div className="flex items-center justify-center p-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="w-full max-w-[400px]">
          <div className="lg:hidden flex items-center gap-3 mb-8"><AthenaMark size={30} /><span className="text-white font-semibold">Athena<span className="text-amber-400">-X</span></span></div>
          <h2 className="text-2xl font-semibold text-white">Sign in</h2>
          <p className="text-[14px] text-zinc-500 mt-1">Use your Athena-X account to open the console.</p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <label className="block">
              <span className="text-[13px] text-zinc-300">Email</span>
              <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 focus-within:border-amber-400/50">
                <Mail size={15} className="text-zinc-500" />
                <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-transparent py-2.5 text-[14px] text-white outline-none" placeholder="you@company.com" />
              </div>
            </label>
            <label className="block">
              <span className="text-[13px] text-zinc-300">Password</span>
              <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 focus-within:border-amber-400/50">
                <Lock size={15} className="text-zinc-500" />
                <input type={show ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-transparent py-2.5 text-[14px] text-white outline-none" placeholder="••••••••" />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} className="text-zinc-500 hover:text-zinc-300">{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
              </div>
            </label>
            {error && <div role="alert" className="text-[13px] text-rose-300 border border-rose-500/25 bg-rose-500/[0.07] rounded-lg px-3 py-2">{error}</div>}
            <button disabled={busy} className="ax-btn-primary w-full py-2.5 text-[14px] flex items-center justify-center gap-2">{busy ? 'Signing in…' : <>Sign in <ArrowRight size={15} /></>}</button>
          </form>

          {meta && !meta.configured && (
            <div className="mt-6 text-[13px] text-amber-200 border border-amber-400/25 bg-amber-400/[0.06] rounded-lg px-3 py-2.5">This server has no AUTH_SECRET, so sign-in is disabled. Set it in the environment and redeploy.</div>
          )}
          {meta?.publicDemo && (
            <p className="mt-6 text-[12px] text-zinc-500">Public demo: everything here is simulated. Set <code className="font-mono text-zinc-400">AUTH_SECRET</code> to run it with private accounts.</p>
          )}
          {meta && meta.demoAccounts.length > 0 && (
            <div className="mt-8 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-[13px] text-zinc-300"><Info size={14} className="text-cyan-300" />Demo accounts</div>
              <p className="text-[12px] text-zinc-500 mt-1">Password for both: <code className="font-mono text-zinc-300">{meta.demoPassword}</code></p>
              <div className="mt-3 grid gap-2">
                {meta.demoAccounts.map((d) => (
                  <button key={d.email} type="button" onClick={() => fill(d.email)} className="flex items-center justify-between rounded-lg border border-white/[0.07] px-3 py-2 text-left hover:border-amber-400/30">
                    <span className="font-mono text-[12px] text-zinc-300">{d.email}</span>
                    <span className="text-[11px] text-zinc-500 capitalize">{d.role}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
