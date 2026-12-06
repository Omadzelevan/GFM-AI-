"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  Brain,
  CreditCard,
  LayoutDashboard,
  Loader2,
  LogOut,
  Package,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  User,
  Wallet,
  WifiOff,
} from "lucide-react";
import clsx from "clsx";
import { money } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import { ToastBanner } from "@/components/ui";

const NAV = [
  { href: "/dashboard", label: "დაფა", icon: LayoutDashboard },
  { href: "/assistant", label: "AI ასისტენტი", icon: Sparkles },
  { href: "/basket", label: "კალათა", icon: ShoppingBasket },
  { href: "/orders", label: "შეკვეთები", icon: Package },
  { href: "/tbc", label: "TBC", icon: CreditCard },
  { href: "/family", label: "ოჯახი", icon: Brain },
  { href: "/security", label: "უსაფრთხოება", icon: ShieldCheck },
  { href: "/plans", label: "პაკეტები", icon: Wallet },
  { href: "/profile", label: "პროფილი", icon: User },
];

const PUBLIC_ROUTES = new Set(["/", "/login", "/register"]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { bootstrap, loading, error, authenticated, authReady, logout, toast, clearToast } = useApp();
  const isPublic = PUBLIC_ROUTES.has(pathname) || pathname.startsWith("/login") || pathname.startsWith("/register");

  useEffect(() => {
    if (!isPublic && authReady && !authenticated) {
      router.replace("/login");
    }
  }, [isPublic, authReady, authenticated, router]);

  if (isPublic) {
    return (
      <>
        {children}
        {toast ? <ToastBanner kind={toast.kind} text={toast.text} onClose={clearToast} /> : null}
      </>
    );
  }

  if (!authReady || !authenticated || (loading && !bootstrap)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> მონაცემები იტვირთება…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
              <Sparkles className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-bold tracking-tight text-slate-900">GFM AI</span>
              <span className="block text-[10px] text-slate-500">Georgian Family Manager AI</span>
            </span>
          </Link>

          <div className="ml-auto flex flex-wrap items-center gap-3">
            {bootstrap ? (
              <div className="hidden rounded-lg bg-slate-50 px-3 py-1.5 text-right sm:block">
                <p className="text-[10px] text-slate-500">{bootstrap.family.name}</p>
                <p className="text-xs font-semibold text-slate-800">
                  კვირა: {money(bootstrap.budget.week_remaining)} დარჩა
                </p>
              </div>
            ) : null}
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-700">
                {(bootstrap?.identity.name || "?").slice(0, 1)}
              </span>
              <div className="hidden text-right sm:block">
                <p className="text-[11px] font-semibold leading-3 text-slate-800">{bootstrap?.identity.name}</p>
                <p className="text-[9px] text-slate-500">{bootstrap?.identity.role}</p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                title="გასვლა"
                className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-2 sm:px-6">
          {NAV.map((item) => {
            const active = item.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {error ? (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6">
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <WifiOff className="h-4 w-4" />
            <span>
              {error} — დარწმუნდით, რომ ბექენდი გაშვებულია <code className="rounded bg-white/60 px-1">127.0.0.1:8000</code>-ზე.
            </span>
          </div>
        </div>
      ) : null}

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">{children}</main>

      <footer className="mx-auto max-w-7xl px-4 pb-6 pt-2 text-[11px] leading-5 text-slate-400 sm:px-6">
        GFM AI · ოჯახის შესყიდვებისა და ბიუჯეტის მართვის სისტემა.
      </footer>

      {toast ? <ToastBanner kind={toast.kind} text={toast.text} onClose={clearToast} /> : null}
    </div>
  );
}
