"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  Brain, CreditCard, LayoutDashboard, Loader2, LogOut, Package,
  ShieldCheck, ShoppingBasket, Sparkles, User, Wallet, WifiOff, PanelLeft,
} from "lucide-react";
import clsx from "clsx";
import { money } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import { ToastBanner } from "@/components/ui";

const NAV = [
  { href: "/dashboard", label: "მთავარი დაფა", icon: LayoutDashboard, group: "სამუშაო სივრცე" },
  { href: "/assistant", label: "AI ასისტენტი", icon: Sparkles, group: "სამუშაო სივრცე" },
  { href: "/basket", label: "კალათა", icon: ShoppingBasket, group: "შესყიდვები" },
  { href: "/orders", label: "შეკვეთები", icon: Package, group: "შესყიდვები" },
  { href: "/tbc", label: "TBC გადახდები", icon: CreditCard, group: "შესყიდვები" },
  { href: "/family", label: "ოჯახი", icon: Brain, group: "მართვა" },
  { href: "/security", label: "უსაფრთხოება", icon: ShieldCheck, group: "მართვა" },
  { href: "/plans", label: "პაკეტები", icon: Wallet, group: "მართვა" },
  { href: "/profile", label: "პროფილი", icon: User, group: "მართვა" },
];

const PUBLIC_ROUTES = new Set(["/", "/login", "/register"]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { bootstrap, loading, error, authenticated, authReady, logout, toast, clearToast } = useApp();
  const isPublic = PUBLIC_ROUTES.has(pathname) || pathname.startsWith("/login") || pathname.startsWith("/register");

  useEffect(() => {
    if (!isPublic && authReady && !authenticated) router.replace("/login");
  }, [isPublic, authReady, authenticated, router]);

  if (isPublic) {
    return <>{children}{toast ? <ToastBanner kind={toast.kind} text={toast.text} onClose={clearToast} /> : null}</>;
  }

  if (!authReady || !authenticated || (loading && !bootstrap)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand-400" /> მონაცემები იტვირთება…
      </div>
    );
  }

  const grouped = ["სამუშაო სივრცე", "შესყიდვები", "მართვა"];

  return (
    <div className="app-frame min-h-screen">
      <aside className="app-sidebar fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r lg:flex">
        <Link href="/dashboard" className="flex h-[82px] items-center gap-3 border-b border-white/10 px-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-indigo-600 text-white shadow-lg shadow-brand-950/30">
            <Sparkles className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-bold tracking-tight text-white">GFM AI</span>
            <span className="mt-0.5 block text-[10px] tracking-wide text-slate-400">FAMILY MANAGEMENT</span>
          </span>
        </Link>

        <div className="px-4 pt-6">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500">მენიუ</p>
          <nav className="mt-3 space-y-5">
            {grouped.map((group) => (
              <div key={group}>
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{group}</p>
                <div className="space-y-1">
                  {NAV.filter((item) => item.group === group).map((item) => {
                    const active = item.href === "/dashboard" ? pathname === item.href : pathname.startsWith(item.href);
                    const Icon = item.icon;
                    return (
                      <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
                        className={clsx("sidebar-link group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all",
                          active ? "sidebar-link-active" : "text-slate-400 hover:bg-white/[.06] hover:text-white")}>
                        <Icon className={clsx("h-[17px] w-[17px] shrink-0", active ? "text-brand-300" : "text-slate-500 group-hover:text-slate-300")} />
                        {item.label}
                        {active ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-300" /> : null}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-auto p-4">
          <div className="rounded-2xl border border-white/10 bg-white/[.04] p-4">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.7)]" />
              <span className="text-[11px] font-medium text-slate-300">სისტემა აქტიურია</span>
            </div>
            <p className="mt-2 text-[10px] leading-4 text-slate-500">ოჯახის შესყიდვები და ბიუჯეტი ერთ სივრცეში.</p>
          </div>
          <p className="mt-4 px-2 text-[10px] text-slate-600">GFM AI · Georgian Family Manager</p>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-[264px]">
        <header className="app-header sticky top-0 z-30 border-b backdrop-blur-xl">
          <div className="flex min-h-[76px] items-center justify-between gap-4 px-4 sm:px-7 xl:px-9">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border lg:hidden">
                <PanelLeft className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-slate-400">GFM AI / WORKSPACE</p>
                <h1 className="mt-0.5 truncate text-sm font-semibold text-slate-900">{NAV.find((item) => item.href === "/dashboard" ? pathname === item.href : pathname.startsWith(item.href))?.label || "მართვის პანელი"}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-4">
              {bootstrap ? (
                <div className="hidden rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2 text-right sm:block">
                  <p className="text-[10px] text-slate-500">{bootstrap.family.name}</p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-800">კვირის ნაშთი · {money(bootstrap.budget.week_remaining)}</p>
                </div>
              ) : null}
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white/80 py-1.5 pl-2 pr-2 sm:pl-2.5 sm:pr-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-xs font-bold text-brand-700">
                  {(bootstrap?.identity.name || "?").slice(0, 1)}
                </span>
                <div className="hidden min-w-0 sm:block">
                  <p className="max-w-32 truncate text-[11px] font-semibold text-slate-800">{bootstrap?.identity.name}</p>
                  <p className="text-[10px] text-slate-500">{bootstrap?.identity.role}</p>
                </div>
                <button type="button" onClick={() => void logout()} title="გასვლა" aria-label="გასვლა"
                  className="ml-1 rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600">
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
          <nav className="mobile-nav flex gap-1 overflow-x-auto border-t px-3 py-2 lg:hidden">
            {NAV.map((item) => {
              const active = item.href === "/dashboard" ? pathname === item.href : pathname.startsWith(item.href);
              const Icon = item.icon;
              return <Link key={item.href} href={item.href} className={clsx("flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium", active ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-100")}>
                <Icon className="h-4 w-4" />{item.label}
              </Link>;
            })}
          </nav>
        </header>

        {error ? (
          <div className="px-4 pt-5 sm:px-7 xl:px-9">
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>{error} — დარწმუნდით, რომ ბექენდი გაშვებულია <code className="rounded bg-white/60 px-1">127.0.0.1:8000</code>-ზე.</span>
            </div>
          </div>
        ) : null}

        <main className="app-main mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-7 sm:py-8 xl:px-9">{children}</main>
        <footer className="px-4 pb-7 text-center text-[10px] text-slate-400 sm:px-7 xl:px-9">GFM AI · ოჯახის შესყიდვებისა და ბიუჯეტის მართვის სისტემა</footer>
      </div>
      {toast ? <ToastBanner kind={toast.kind} text={toast.text} onClose={clearToast} /> : null}
    </div>
  );
}
