"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { BadgeCheck, Check, Loader2, ShieldCheck, Sparkles, Wallet, X } from "lucide-react";
import { api, dateKa, money } from "@/lib/api";
import type { PlansResponse } from "@/lib/types";
import { useApp } from "@/components/AppProvider";
import { Alert, Card, EmptyState, Spinner } from "@/components/ui";

export default function PlansPage() {
  const { bootstrap, notify } = useApp();
  const [data, setData] = useState<PlansResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<PlansResponse>("/plans"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "პაკეტები ვერ ჩაიტვირთა.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function subscribe(planId: string) {
    setBusy(planId);
    try {
      const result = await api<{ subscription: PlansResponse["current"]; charged: boolean }>(`/plans/${planId}/subscribe`, {
        method: "POST",
      });
      notify({
        kind: "success",
        text: `პაკეტი განახლდა: ${result.subscription.plan_name_ka}. ბარათი არ ჩამოჭრილა.`,
      });
      await load();
    } catch (err) {
      notify({ kind: "error", text: err instanceof Error ? err.message : "პაკეტის შეცვლა ვერ შესრულდა." });
    } finally {
      setBusy(null);
    }
  }

  if (error) return <EmptyState title="პაკეტები ვერ ჩაიტვირთა" hint={error} />;
  if (!data) return <Spinner label="პაკეტები იტვირთება…" />;

  const isOwner = bootstrap?.identity.is_owner ?? false;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">სატარიფო პაკეტები</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          თვიური გეგმა არის პროდუქტის შემოსავლის წყარო. მიმდინარე პაკეტი: <strong>{data.current.plan_name_ka}</strong>
          {data.current.renews_at ? ` · განახლება ${dateKa(data.current.renews_at)}` : ""}.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {data.plans.map((plan) => {
          const active = data.current.plan_id === plan.id && data.current.status === "active";
          const granted = plan.rights.filter((r) => r.granted);
          const missing = plan.rights.filter((r) => !r.granted);
          return (
            <article
              key={plan.id}
              className={`relative flex flex-col overflow-hidden rounded-2xl border ${
                plan.highlight ? "border-brand-500 bg-white shadow-md" : "border-slate-200 bg-white"
              }`}
            >
              <div className="relative aspect-[16/9] w-full bg-brand-50">
                <Image
                  src={plan.image_url}
                  alt={`${plan.name_ka} — პაკეტის ილუსტრაცია`}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                  className="object-cover"
                />
                {plan.highlight && !active ? (
                  <span className="absolute left-3 top-3 rounded-full bg-brand-600 px-3 py-1 text-[10px] font-semibold text-white">
                    რეკომენდებული
                  </span>
                ) : null}
                {active ? (
                  <span className="absolute right-3 top-3 rounded-full bg-emerald-600 px-3 py-1 text-[10px] font-semibold text-white">
                    აქტიური
                  </span>
                ) : null}
              </div>

              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">{plan.name_ka}</h2>
                    <p className="mt-1 text-3xl font-bold tracking-tight">{money(plan.price)}</p>
                    <p className="text-[11px] text-slate-500">თვეში · {plan.limits_ka}</p>
                  </div>
                  <Wallet className="mt-1 h-5 w-5 shrink-0 text-slate-300" />
                </div>

                <p className="mt-3 text-xs font-medium text-brand-700">{plan.tagline_ka}</p>
                <p className="mt-2 text-xs leading-5 text-slate-600">{plan.description_ka}</p>

                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">პარამეტრები</p>
                  <dl className="mt-2 grid grid-cols-2 gap-2">
                    {plan.parameters.map((p) => (
                      <div key={p.label_ka} className="rounded-lg bg-slate-50 px-2.5 py-2">
                        <dt className="text-[10px] text-slate-500">{p.label_ka}</dt>
                        <dd className="text-xs font-semibold text-slate-800">{p.value_ka}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="mt-4 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">რა უფლებებს იძლევა</p>
                  <ul className="mt-2 space-y-2">
                    {granted.map((r) => (
                      <li key={r.key} className="flex items-start gap-2 text-xs">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>
                          <span className="font-medium text-slate-800">{r.label_ka}</span>
                          <span className="block text-[11px] leading-4 text-slate-500">{r.detail_ka}</span>
                        </span>
                      </li>
                    ))}
                    {missing.map((r) => (
                      <li key={r.key} className="flex items-start gap-2 text-xs">
                        <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />
                        <span>
                          <span className="font-medium text-slate-400 line-through">{r.label_ka}</span>
                          <span className="block text-[11px] leading-4 text-slate-400">{r.detail_ka}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 flex items-center gap-1.5 text-[10px] text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5" /> უსაფრთხო გადახდა · ბარათი არ იჭრება
                </div>

                <button
                  type="button"
                  onClick={() => void subscribe(plan.id)}
                  disabled={!isOwner || busy !== null || active}
                  className={`mt-4 w-full ${plan.highlight ? "btn-primary" : "btn-secondary"}`}
                >
                  {busy === plan.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : active ? (
                    <BadgeCheck className="h-4 w-4" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {active ? "მიმდინარე პაკეტი" : busy === plan.id ? "იცვლება…" : "პაკეტის არჩევა"}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <Card className="p-5">
        <Alert tone="info" title="ბილინგი">
          {data.billing_note_ka} {!isOwner ? "პაკეტის შეცვლა მხოლოდ ოჯახის მფლობელს შეუძლია." : ""}
        </Alert>
      </Card>
    </div>
  );
}
