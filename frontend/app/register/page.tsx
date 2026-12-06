"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export default function RegisterPage() {
  const router = useRouter();
  const { register, authenticated, authReady } = useApp();
  const [fullName, setFullName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [city, setCity] = useState("თბილისი");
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
      await register({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        family_name: familyName.trim(),
        city,
      });
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "რეგისტრაცია ვერ შესრულდა.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="hidden flex-1 flex-col justify-between bg-gradient-to-br from-brand-700 to-slate-950 p-10 text-white lg:flex">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"><Sparkles className="h-5 w-5" /></span>
          <span className="text-sm font-bold tracking-tight">GFM AI</span>
        </Link>
        <div className="max-w-md">
          <h2 className="text-3xl font-bold leading-tight">შექმენი ოჯახის AI პროფილი წუთში.</h2>
          <ul className="mt-5 space-y-2 text-sm text-brand-100">
            <li>• 1,500 ₾ თვიური და 250 ₾ კვირეული საწყისი ბიუჯეტი</li>
            <li>• 100 ₾ ავტონომიური ლიმიტი ადამიანის დამტკიცებით</li>
            <li>• TBC ბარათის დამატება</li>
            <li>• ოჯახის თანხის მოთხოვნები</li>
          </ul>
        </div>
        <p className="text-[10px] text-brand-200/70">რეგისტრაცია უფასოა · ბარათი არ იჭრება</p>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-6 inline-flex items-center gap-2 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white"><Sparkles className="h-5 w-5" /></span>
            <span className="text-sm font-bold">GFM AI</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">რეგისტრაცია</h1>
          <p className="mt-1 text-sm text-slate-500">შექმენი ოჯახი და დაიწყე დაზოგვა.</p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                <span className="label">სახელი და გვარი</span>
                <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="input" placeholder="ნინო ციკლაძე" />
              </label>
              <label>
                <span className="label">ოჯახის სახელი</span>
                <input value={familyName} onChange={(e) => setFamilyName(e.target.value)} className="input" placeholder="ციკლაძეების ოჯახი" />
              </label>
            </div>
            <label>
              <span className="label">ქალაქი</span>
              <input value={city} onChange={(e) => setCity(e.target.value)} className="input" placeholder="თბილისი" />
            </label>
            <label>
              <span className="label">ელფოსტა</span>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="you@family.ge" autoComplete="email" />
            </label>
            <label>
              <span className="label">პაროლი (მინ. 8 სიმბოლო)</span>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
                placeholder="••••••••"
                autoComplete="new-password"
              />
            </label>
            {error ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p> : null}
            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              {busy ? "იქმნება…" : "ოჯახის შექმნა"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            უკვე გაქვთ ანგარიში?{" "}
            <Link href="/login" className="font-semibold text-brand-600 hover:underline">შესვლა</Link>
          </p>
          <p className="mt-2 text-center text-[10px] leading-4 text-slate-400">
            რეგისტრაციით ეთანხმები მომსახურების პირობებს.
          </p>
        </div>
      </div>
    </div>
  );
}
