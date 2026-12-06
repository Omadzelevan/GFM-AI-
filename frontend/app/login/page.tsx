"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, LockKeyhole, Mail, Sparkles } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export default function LoginPage() {
  const router = useRouter();
  const { login, authenticated, authReady } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authReady && authenticated) router.replace("/dashboard");
  }, [authReady, authenticated, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "შესვლა ვერ შესრულდა.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="hidden flex-1 flex-col justify-between bg-gradient-to-br from-slate-950 to-brand-700 p-10 text-white lg:flex">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"><Sparkles className="h-5 w-5" /></span>
          <span className="text-sm font-bold tracking-tight">GFM AI</span>
        </Link>
        <div className="max-w-md">
          <h2 className="text-3xl font-bold leading-tight">ოჯახის შესყიდვები — ერთ AI-ს ხელში.</h2>
          <p className="mt-3 text-sm leading-6 text-brand-100">
            ბიუჯეტი, ფასების შედარება, გადახდები და ოჯახის თანხის მოთხოვნები.
          </p>
        </div>
        <p className="text-[10px] text-brand-200/70">უსაფრთხო გადახდები · მონაცემები დაცულია</p>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-6 inline-flex items-center gap-2 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white"><Sparkles className="h-5 w-5" /></span>
            <span className="text-sm font-bold">GFM AI</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">შესვლა</h1>
          <p className="mt-1 text-sm text-slate-500">გააგრძელე ოჯახის დაშბორდიდან.</p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <label>
              <span className="label">ელფოსტა</span>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input pl-9"
                  placeholder="you@family.ge"
                  autoComplete="email"
                />
              </div>
            </label>
            <label>
              <span className="label">პაროლი</span>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input pl-9"
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
              </div>
            </label>
            {error ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p> : null}
            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              {busy ? "შესვლა…" : "შესვლა"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            ანგარიში არ გაქვთ?{" "}
            <Link href="/register" className="font-semibold text-brand-600 hover:underline">დარეგისტრირდი</Link>
          </p>
        </div>
      </div>
    </div>
  );
}