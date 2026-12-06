"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CreditCard,
  History,
  Plus,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Wallet,
} from "lucide-react";
import { api, dateKa, money } from "@/lib/api";
import type { Shortfall, TbcOverview } from "@/lib/types";
import { useApp } from "@/components/AppProvider";
import { Alert, Badge, Card, CardHeader, EmptyState, Spinner, Stat, StatusBadge } from "@/components/ui";

export default function TbcPage() {
  const { notify, bootstrap } = useApp();
  const [data, setData] = useState<TbcOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [holder, setHolder] = useState("");
  const [pan, setPan] = useState("");
  const [month, setMonth] = useState("12");
  const [year, setYear] = useState("2029");
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("250");
  const [shortfall, setShortfall] = useState<Shortfall | null>(null);
  const [calculating, setCalculating] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<TbcOverview>("/tbc/overview"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "TBC მონაცემები ვერ ჩაიტვირთა.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function addCard(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/tbc/cards", {
        method: "POST",
        body: JSON.stringify({
          holder_name: holder.trim(),
          pan,
          expiry_month: Number(month),
          expiry_year: Number(year),
          make_default: true,
        }),
      });
      setHolder("");
      setPan("");
      notify({ kind: "success", text: "ბარათი დაემატა — შენახულია მხოლოდ ბოლო 4 ციფრი." });
      await load();
    } catch (err) {
      notify({ kind: "error", text: err instanceof Error ? err.message : "ბარათი ვერ დაემატა." });
    } finally {
      setBusy(false);
    }
  }

  async function removeCard(id: string) {
    try {
      await api(`/tbc/cards/${id}`, { method: "DELETE" });
      notify({ kind: "info", text: "ბარათი წაიშალა." });
      await load();
    } catch (err) {
      notify({ kind: "error", text: err instanceof Error ? err.message : "წაშლა ვერ შესრულდა." });
    }
  }

  async function makeDefault(id: string) {
    try {
      await api(`/tbc/cards/${id}/default`, { method: "POST" });
      await load();
    } catch (err) {
      notify({ kind: "error", text: err instanceof Error ? err.message : "ვერ შეიცვალა." });
    }
  }

  async function calculate() {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return;
    setCalculating(true);
    try {
      setShortfall(await api<Shortfall>(`/tbc/shortfall?amount=${encodeURIComponent(String(n))}`));
    } catch (err) {
      notify({ kind: "error", text: err instanceof Error ? err.message : "გაანგარიშება ვერ შესრულდა." });
    } finally {
      setCalculating(false);
    }
  }

  if (error) return <EmptyState title="TBC ჰაბი ვერ ჩაიტვირთა" hint={error} />;
  if (!data) return <Spinner label="TBC ჰაბი იტვირთება…" />;

  const defaultCard = data.cards.find((c) => c.is_default) || data.cards[0];
  const totalSpent = data.history.transactions.filter((t) => t.status === "succeeded").reduce((s, t) => s + t.amount, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">TBC გადახდების ჰაბი</h1>
            <Badge tone="green">აქტიური</Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            ბარათის მართვა, გადახდების ისტორია, პარტნიორი მაღაზიები და ოჯახური ბიუჯეტის განაწილება.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/plans" className="btn-secondary text-xs"><Wallet className="h-3.5 w-3.5" /> პაკეტები</Link>
          <Link href="/family" className="btn-primary text-xs"><Sparkles className="h-3.5 w-3.5" /> თანხის მოთხოვნა</Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="გადახდის სისტემა" value="TBC Checkout" hint="უსაფრთხო და დაკავშირებული" tone="good" />
        <Stat label="დამატებული ბარათი" value={String(data.cards.length)} hint={defaultCard ? `${defaultCard.brand.toUpperCase()} · ${defaultCard.masked}` : "ბარათი ჯერ არ არის"} />
        <Stat label="თვიური პაკეტი" value={data.subscription.plan_name_ka} hint={`${money(data.subscription.price)} / თვე`} />
        <Stat label="გადახდების ისტორია" value={money(totalSpent)} hint={`${data.history.transactions.length} წარმატებული ტრანზაქცია`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="TBC ბარათები" subtitle="უსაფრთხო შენახვა — მხოლოდ ბოლო 4 ციფრი ინახება" right={<CreditCard className="h-5 w-5 text-slate-400" />} />
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            {data.cards.map((card) => (
              <div key={card.id} className="rounded-2xl bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 p-5 text-white shadow-md">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="inline-block rounded bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      {card.brand}
                    </span>
                    <p className="mt-3 font-mono text-base tracking-widest text-white/90">{card.masked}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    {card.is_default ? <span className="rounded-full bg-emerald-500/80 px-2.5 py-0.5 text-[10px] font-semibold text-white">ძირითადი</span> : null}
                  </div>
                </div>
                <div className="mt-5 flex items-end justify-between">
                  <div>
                    <p className="text-[10px] text-blue-200">მფლობელი</p>
                    <p className="text-xs font-semibold tracking-wide">{card.holder_name}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-blue-200">ვადა</p>
                    <p className="font-mono text-xs font-semibold">
                      {String(card.expiry_month).padStart(2, "0")}/{String(card.expiry_year).slice(-2)}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex gap-2 border-t border-white/10 pt-3">
                  {!card.is_default ? (
                    <button type="button" onClick={() => void makeDefault(card.id)} className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-medium hover:bg-white/20">
                      ძირითად გახდომა
                    </button>
                  ) : null}
                  <button type="button" onClick={() => void removeCard(card.id)} className="ml-auto rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-200 hover:bg-rose-500/30">
                    <Trash2 className="mr-1 inline h-3.5 w-3.5" /> წაშლა
                  </button>
                </div>
              </div>
            ))}
            {!data.cards.length ? (
              <div className="sm:col-span-2">
                <EmptyState title="ბარათი ჯერ არ არის" hint="დაამატე ბარათი ქვემოთ სწრაფი გადახდებისთვის." />
              </div>
            ) : null}
          </div>
          <form onSubmit={addCard} className="border-t border-slate-100 p-5">
            <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-slate-600"><Plus className="h-3.5 w-3.5" /> ახალი ბარათის დამატება</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <span className="label">მფლობელი</span>
                <input required value={holder} onChange={(e) => setHolder(e.target.value)} className="input" placeholder="NINO TSIKLADZE" />
              </label>
              <label>
                <span className="label">ბარათის ნომერი</span>
                <input required value={pan} onChange={(e) => setPan(e.target.value)} className="input font-mono" inputMode="numeric" placeholder="4242 4242 4242 4242" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  <span className="label">თვე</span>
                  <input required value={month} onChange={(e) => setMonth(e.target.value)} className="input" inputMode="numeric" placeholder="12" />
                </label>
                <label>
                  <span className="label">წელი</span>
                  <input required value={year} onChange={(e) => setYear(e.target.value)} className="input" inputMode="numeric" placeholder="2029" />
                </label>
              </div>
              <div className="flex items-end">
                <button type="submit" disabled={busy} className="btn-primary w-full">
                  <CreditCard className="h-4 w-4" /> {busy ? "ემატება…" : "ბარათის დამატება"}
                </button>
              </div>
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-4 text-slate-500">
              <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
              მონაცემები სრულად დაცულია და არ ილოგება.
            </p>
          </form>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="ბიუჯეტი და განაწილება" subtitle="თუ თანხა არ ყოფნის" right={<Wallet className="h-5 w-5 text-slate-400" />} />
            <div className="space-y-3 p-5">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] text-slate-500">დარჩენილი თვიური</p>
                  <p className="mt-0.5 font-semibold tabular-nums">{money(data.budget.month_remaining)}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] text-slate-500">დარჩენილი კვირეული</p>
                  <p className="mt-0.5 font-semibold tabular-nums">{money(data.budget.week_remaining)}</p>
                </div>
              </div>
              <label>
                <span className="label">სასურველი შესყიდვის თანხა (₾)</span>
                <div className="flex gap-2">
                  <input value={amount} onChange={(e) => setAmount(e.target.value)} className="input" inputMode="decimal" />
                  <button type="button" onClick={() => void calculate()} disabled={calculating} className="btn-secondary shrink-0">
                    {calculating ? "…" : "გამოთვლა"}
                  </button>
                </div>
              </label>
              {shortfall ? (
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-slate-800">
                    დეფიციტი: {money(shortfall.shortfall)}
                  </p>
                  <p className="mt-1 text-[11px] leading-4 text-slate-500">{shortfall.note_ka}</p>
                  {shortfall.suggested_split.length ? (
                    <ul className="mt-2 space-y-1">
                      {shortfall.suggested_split.map((s) => (
                        <li key={s.user_id} className="flex justify-between text-[11px]">
                          <span className="text-slate-600">{s.name}</span>
                          <span className="font-medium tabular-nums">{money(s.share)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <Link href="/family" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 hover:underline">
                    თანხის მოთხოვნის შექმნა <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ) : null}
              <p className="text-[10px] leading-4 text-slate-400">ავტომატური დარიცხვა არ ხდება. განაწილება წინადადებაა.</p>
            </div>
          </Card>

          <Card>
            <CardHeader title="აქტიური პაკეტი" subtitle={data.subscription.status} right={<BadgeCheck className="h-5 w-5 text-slate-400" />} />
            <div className="p-5">
              <p className="text-lg font-bold text-slate-900">{data.subscription.plan_name_ka}</p>
              <p className="text-xs text-slate-500">{money(data.subscription.price)} / თვე</p>
              {data.subscription.renews_at ? <p className="mt-1 text-[10px] text-slate-400">განახლება: {dateKa(data.subscription.renews_at)}</p> : null}
              <Link href="/plans" className="btn-secondary mt-3 w-full text-xs">პაკეტების ნახვა</Link>
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="გადახდების ისტორია" subtitle={data.history.source_note_ka} right={<History className="h-5 w-5 text-slate-400" />} />
          {data.history.transactions.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>თარიღი</th>
                    <th>მაღაზია</th>
                    <th>პროვაიდერი</th>
                    <th>სტატუსი</th>
                    <th className="text-right">თანხა</th>
                  </tr>
                </thead>
                <tbody>
                  {data.history.transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="whitespace-nowrap text-xs text-slate-500">{dateKa(tx.created_at)}</td>
                      <td className="text-xs">{tx.merchants.join(", ") || "—"}</td>
                      <td className="text-xs">{tx.provider_label}</td>
                      <td><StatusBadge status={tx.status} /></td>
                      <td className="text-right font-semibold tabular-nums">{money(tx.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-5"><EmptyState title="გადახდის ისტორია ცარიელია" hint="პირველი შეკვეთის შემდეგ ისტორია აქ გამოჩნდება." /></div>
          )}
        </Card>

        <Card>
          <CardHeader title="მაღაზიების სიხშირე" subtitle="რამდენჯერ ყიდულობს ოჯახი" right={<Store className="h-5 w-5 text-slate-400" />} />
          <ul className="divide-y divide-slate-100">
            {data.history.merchant_frequency.slice(0, 8).map((m) => (
              <li key={m.merchant_id} className="flex items-center justify-between px-5 py-2.5">
                <div>
                  <p className="text-sm font-medium text-slate-800">{m.merchant}</p>
                  <p className="text-[10px] text-slate-500">{m.purchases} შესყიდვა · {dateKa(m.last_purchase)}</p>
                </div>
                <span className="text-xs font-semibold tabular-nums">{money(m.spent)}</span>
              </li>
            ))}
            {!data.history.merchant_frequency.length ? <li className="px-5 py-6"><EmptyState title="მონაცემი არ არის" /></li> : null}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader title="პარტნიორი მაღაზიები" subtitle="TBC პარტნიორები და გადამოწმებული მაღაზიები" right={<BadgeCheck className="h-5 w-5 text-slate-400" />} />
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>მაღაზია</th>
                <th>TBC პარტნიორი</th>
                <th>ვერიფიკაცია</th>
                <th>მიტანა</th>
                <th>ETA</th>
              </tr>
            </thead>
            <tbody>
              {data.partners.map((p) => (
                <tr key={p.id}>
                  <td className="font-medium text-slate-800">{p.name}</td>
                  <td>{p.tbc_partner ? <Badge tone="blue">TBC</Badge> : <Badge tone="slate">—</Badge>}</td>
                  <td>{p.verified ? <Badge tone="green">verified</Badge> : <Badge tone="amber">pending</Badge>}</td>
                  <td className="text-xs">{money(p.delivery_fee)}</td>
                  <td className="text-xs">{p.eta_minutes} წთ</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 p-4">
          <Alert tone="info" title="ინტეგრაციის სტატუსი">
            TBC Checkout-ის endpoint-ები დოკუმენტაციის მიხედვითაა იმპლემენტირებული. მიმდინარე მომხმარებელი: {bootstrap?.identity.name}.
          </Alert>
        </div>
      </Card>
    </div>
  );
}
