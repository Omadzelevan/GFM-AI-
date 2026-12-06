"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Info, Minus, Plus, Search, ShoppingBasket, Store, Trash2, Truck } from "lucide-react";
import { ApiError, api, dateKa, money } from "@/lib/api";
import type { Basket, BasketItem } from "@/lib/types";
import { useApp } from "@/components/AppProvider";
import { Badge, Card, CardHeader, EmptyState, Progress, Spinner } from "@/components/ui";

type ProductOffer = {
  product: { id: string; name_ka: string; category: string; brand?: string; size_label?: string };
  merchant: { id: string; name: string; verification_status: string; available: boolean };
  price: number;
  stock: number;
};

export default function BasketPage() {
  const { userId } = useApp();
  const [basket, setBasket] = useState<Basket | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [replaceFor, setReplaceFor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<ProductOffer[]>([]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api<{ basket: Basket | null; run: { order_id: string | null } | null }>("/baskets/latest")
      .then((data) => {
        if (!alive) return;
        setBasket(data.basket);
        setOrderId(data.run?.order_id || null);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "კალათა ვერ ჩაიტვირთა"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [userId]);

  const bestTotal = useMemo(() => {
    if (!basket) return 0;
    return basket.items.reduce((sum, item) => {
      const verified = (item.alternatives || []).filter(
        (a) => a.merchant.verification_status === "verified" && a.merchant.available && a.stock > 0,
      );
      const cheapest = verified.length ? Math.min(...verified.map((a) => a.price)) : item.unit_price;
      return sum + cheapest * item.quantity;
    }, 0);
  }, [basket]);

  function failure(err: unknown, fallback: string) {
    setEditError(err instanceof ApiError ? err.message : fallback);
  }

  async function applyItemEdit(item: BasketItem, body: { quantity?: number; product_id?: string; merchant_id?: string }) {
    if (!basket) return;
    setBusy(item.id || null);
    setEditError(null);
    try {
      const data = await api<{ basket: Basket }>(`/baskets/${basket.id}/items/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setBasket(data.basket);
      setOrderId(null);
      setReplaceFor(null);
      setSearch("");
      setResults([]);
    } catch (err) {
      failure(err, "ცვლილება ვერ შესრულდა.");
    } finally {
      setBusy(null);
    }
  }

  async function deleteItem(item: BasketItem) {
    if (!basket) return;
    setBusy(item.id || null);
    setEditError(null);
    try {
      const data = await api<{ basket: Basket }>(`/baskets/${basket.id}/items/${item.id}`, { method: "DELETE" });
      setBasket(data.basket);
      setOrderId(null);
    } catch (err) {
      failure(err, "პროდუქტი ვერ წაიშალა.");
    } finally {
      setBusy(null);
    }
  }

  async function runSearch(term: string) {
    setSearch(term);
    if (term.trim().length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      setResults(await api<ProductOffer[]>(`/products?query=${encodeURIComponent(term.trim())}&limit=10`));
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function createOrder() {
    if (!basket) return;
    setBusy("checkout");
    setEditError(null);
    try {
      const data = await api<{ order: { id: string } }>(`/baskets/${basket.id}/checkout`, { method: "POST" });
      setOrderId(data.order.id);
      const fresh = await api<{ basket: Basket }>(`/baskets/${basket.id}`);
      setBasket(fresh.basket);
    } catch (err) {
      failure(err, "შეკვეთა ვერ შეიქმნა.");
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <Spinner label="კალათა იტვირთება…" />;
  if (error) return <EmptyState title="კალათა ვერ ჩაიტვირთა" hint={error} />;
  if (!basket) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">კალათა და ფასების შედარება</h1>
        <EmptyState title="ჯერ არ არის შექმნილი კალათა" hint="გაუშვით AI ასისტენტი ქართული მოთხოვნით — კალათა ავტომატურად აშენდება." />
        <Link href="/assistant" className="btn-primary"><ShoppingBasket className="h-4 w-4" /> ასისტენტში გადასვლა</Link>
      </div>
    );
  }

  const deliveries = basket.deliveries || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">კალათა და ფასების შედარება</h1>
          <p className="mt-1 text-sm text-slate-500">
            {basket.id} · შექმნილია {dateKa(basket.created_at)} · {basket.items.length} პროდუქტი · რეჟიმი: {basket.mode}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/assistant" className="btn-secondary"><ShoppingBasket className="h-4 w-4" /> ახალი კალათა</Link>
          {!orderId && basket.items.length ? (
            <button type="button" onClick={createOrder} disabled={busy === "checkout"} className="btn-primary">
              {busy === "checkout" ? "იქმნება…" : "შეკვეთის შექმნა"} <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
          {orderId ? <Link href={`/orders?order=${orderId}`} className="btn-primary">შეკვეთა <ArrowRight className="h-4 w-4" /></Link> : null}
        </div>
      </div>

      {editError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">{editError}</div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">კალათის ჯამი</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{money(basket.total)}</p>
          <p className="mt-1 text-[11px] text-slate-500">პროდუქტები {money(basket.items_total)} + მიწოდება {money(basket.delivery_total)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">დაზოგვა</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-600">{money(basket.savings)}</p>
          <p className="mt-1 text-[11px] text-slate-500">საბაზისო ვარიანტი {money(basket.baseline_total ?? 0)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">მაღაზიები</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{basket.merchant_ids.length}</p>
          <p className="mt-1 text-[11px] text-slate-500">{basket.merchant_names?.join(", ") || basket.merchant_ids.join(", ")}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">ყველაზე იაფი ვერიფიცირებული</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{money(bestTotal)}</p>
          <p className="mt-1 text-[11px] text-slate-500">მხოლოდ პროდუქტები, მიწოდების გარეშე</p>
        </div>
      </div>

      <Card>
        <CardHeader
          title="კალათის შემადგენლობა"
          subtitle="ფასები ხელახლა გამოითვლება კატალოგიდან; აგენტის მიერ შემოთავაზებული ფასი არ გამოიყენება"
          right={<Badge tone="blue">{money(basket.total)}</Badge>}
        />
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>პროდუქტი</th>
                <th>მაღაზია</th>
                <th className="text-right">რაოდ.</th>
                <th className="text-right">ერთეული</th>
                <th className="text-right">ჯამი</th>
                <th>სხვა შეთავაზებები</th>
                <th className="text-right">მოქმედება</th>
              </tr>
            </thead>
            <tbody>
              {basket.items.map((item) => {
                const verified = (item.alternatives || []).filter(
                  (a) => a.merchant.verification_status === "verified" && a.merchant.available && a.stock > 0,
                );
                const cheapest = verified.length ? Math.min(...verified.map((a) => a.price)) : null;
                const others = verified.filter((a) => a.merchant.id !== item.merchant_id).sort((a, z) => a.price - z.price);
                const unverified = (item.alternatives || []).filter((a) => a.merchant.verification_status !== "verified");
                return (
                  <Fragment key={item.id || `${item.product_id}-${item.merchant_id}`}>
                  <tr>
                    <td>
                      <div className="flex items-center gap-3">
                        <Image
                          src={item.image_url || "/products/pantry.jpg"}
                          alt={item.name_ka}
                          width={56}
                          height={56}
                          className="h-14 w-14 shrink-0 rounded-lg border border-slate-100 object-cover"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800">{item.name_ka}</p>
                          <p className="text-[11px] text-slate-500">
                            {[item.brand, item.size_label].filter(Boolean).join(" · ") || item.category_label_ka || item.category}
                          </p>
                          {item.brand || item.size_label ? (
                            <p className="text-[10px] text-slate-400">{item.category_label_ka || item.category}</p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td>
                      <p className="text-xs font-medium text-slate-700">{item.merchant_name || item.merchant_id}</p>
                      {item.is_essential ? <Badge tone="slate">აუცილებელი</Badge> : null}
                    </td>
                    <td className="text-right tabular-nums">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => applyItemEdit(item, { quantity: item.quantity - 1 })}
                          disabled={item.quantity <= 1 || busy === item.id}
                          className="rounded-lg border border-slate-200 p-1 text-slate-600 disabled:opacity-40"
                          aria-label="რაოდენობის შემცირება"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center font-medium">{busy === item.id ? "…" : item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => applyItemEdit(item, { quantity: item.quantity + 1 })}
                          disabled={item.quantity >= 10 || busy === item.id}
                          className="rounded-lg border border-slate-200 p-1 text-slate-600 disabled:opacity-40"
                          aria-label="რაოდენობის გაზრდა"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="text-right tabular-nums">{money(item.unit_price)}</td>
                    <td className="text-right font-medium tabular-nums">{money(item.line_total)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {others.slice(0, 3).map((o) => (
                          <span
                            key={o.merchant.id}
                            className={`rounded-full px-2 py-0.5 text-[10px] ${cheapest !== null && o.price === cheapest ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                          >
                            {o.merchant.name}: {money(o.price)}
                          </span>
                        ))}
                        {!others.length ? <span className="text-[11px] text-slate-400">ერთადერთი ვერიფიცირებული შეთავაზება</span> : null}
                        {unverified.length ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">+{unverified.length} არავერიფიცირებული (დაბლოკილი)</span> : null}
                      </div>
                      {item.reason_ka ? <p className="mt-1 text-[10px] text-slate-400">{item.reason_ka}</p> : null}
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setReplaceFor(replaceFor === item.id ? null : (item.id || null));
                            setSearch("");
                            setResults([]);
                          }}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:border-brand-300 hover:bg-brand-50"
                        >
                          {replaceFor === item.id ? "დახურვა" : "შეცვლა"}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteItem(item)}
                          disabled={busy === item.id}
                          className="rounded-lg border border-rose-200 p-1 text-rose-600 disabled:opacity-40"
                          aria-label="კალათიდან წაშლა"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {replaceFor === item.id ? (
                    <tr className="bg-slate-50/70">
                      <td colSpan={7} className="px-3 py-3">
                        <p className="mb-2 text-[11px] font-medium text-slate-600">
                          შეცვალე „{item.name_ka}“ სხვა პროდუქტით — ფასი და მიწოდება ხელახლა გამოითვლება.
                        </p>
                        <div className="flex items-center gap-2">
                          <Search className="h-4 w-4 text-slate-400" />
                          <input
                            value={search}
                            onChange={(e) => runSearch(e.target.value)}
                            placeholder="მოძებნე პროდუქტი (მინ. 2 სიმბოლო)…"
                            className="input h-9 flex-1"
                            autoFocus
                          />
                        </div>
                        {searching ? <p className="mt-2 text-[11px] text-slate-500">იძებნება…</p> : null}
                        {results.length ? (
                          <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                            {results.map((offer) => (
                              <li key={`${offer.product.id}-${offer.merchant.id}`} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-800">{offer.product.name_ka}</p>
                                  <p className="text-[11px] text-slate-500">
                                    {offer.merchant.name}
                                    {offer.merchant.verification_status !== "verified" ? " · არავერიფიცირებული" : ""}
                                    {" · მარაგი "}
                                    {offer.stock}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <span className="font-semibold tabular-nums text-slate-700">{money(offer.price)}</span>
                                  <button
                                    type="button"
                                    disabled={busy === item.id || offer.merchant.verification_status !== "verified" || offer.stock < 1}
                                    onClick={() => applyItemEdit(item, { product_id: offer.product.id, merchant_id: offer.merchant.id })}
                                    className="rounded-lg bg-brand-600 px-2 py-1 text-[11px] font-medium text-white disabled:opacity-40"
                                  >
                                    არჩევა
                                  </button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        {!searching && search.trim().length >= 2 && !results.length ? (
                          <p className="mt-2 text-[11px] text-slate-500">პროდუქტი ვერ მოიძებნა.</p>
                        ) : null}
                      </td>
                    </tr>
                  ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {deliveries.length ? (
          <div className="border-t border-slate-100 p-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600"><Truck className="h-3.5 w-3.5" /> მიწოდება</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {deliveries.map((d) => (
                <div key={d.merchant_id} className="rounded-xl bg-slate-50 p-3 text-xs">
                  <p className="font-medium text-slate-800">{d.merchant_name}</p>
                  <p className="text-slate-500">ქვეჯამი {money(d.subtotal)} · მიწოდება {money(d.delivery_fee)}</p>
                  <p className="text-[10px] text-slate-400">უფასო მიწოდება {money(d.free_threshold)}-დან · ETA {d.eta_minutes} წთ</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="რატომ ეს კალათა" subtitle="ოპტიმიზატორის განმარტება" right={<Info className="h-4 w-4 text-slate-400" />} />
          <div className="space-y-3 p-4 text-sm leading-6 text-slate-600">
            <p>{basket.explanation_ka || basket.notes_ka || "განმარტება მიუწვდომელია."}</p>
            <div className="rounded-xl bg-slate-50 p-3 text-xs">
              <p className="font-medium text-slate-700">უსაფრთხოების შეზღუდვები</p>
              <ul className="mt-1 space-y-0.5 text-slate-500">
                <li>• მხოლოდ ვერიფიცირებული მაღაზიები; არავერიფიცირებული შეთავაზებები იბლოკება.</li>
                <li>• ალკოჰოლი და რეცეპტული მედიკამენტები დაბლოკილია პოლიტიკით.</li>
                <li>• ფასი გადამოწმდება გადახდის მომენტში — ცვლილება იწვევს აღდგენას.</li>
              </ul>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="შედარების ვიზუალი" subtitle="ვერიფიცირებული უმცირესი ფასი vs კალათის ფასი" right={<BadgeCheck className="h-4 w-4 text-slate-400" />} />
          <div className="space-y-3 p-4">
            {basket.items.slice(0, 8).map((item) => {
              const verified = (item.alternatives || []).filter(
                (a) => a.merchant.verification_status === "verified" && a.merchant.available && a.stock > 0,
              );
              const cheapest = verified.length ? Math.min(...verified.map((a) => a.price)) : null;
              if (cheapest === null) return null;
              const diff = item.unit_price - cheapest;
              const max = Math.max(item.unit_price, cheapest) || 1;
              return (
                <div key={item.product_id} className="text-xs">
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-700">{item.name_ka}</span>
                    <span className={diff > 0.01 ? "text-amber-600" : "text-emerald-600"}>
                      {diff > 0.01 ? `+${money(diff)}` : "საუკეთესო"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Progress value={(cheapest / max) * 100} tone="emerald" />
                    <span className="w-16 text-right tabular-nums text-slate-500">{money(cheapest)}</span>
                  </div>
                </div>
              );
            })}
            <p className="text-[10px] leading-4 text-slate-400">შედარება მხოლოდ პროდუქტის ფასს ითვლის; საბოლოო არჩევანი მიწოდების ღირებულებასაც ითვალისწინებს.</p>
            {basket.price_note_ka ? <p className="text-[10px] text-slate-400">{basket.price_note_ka}</p> : null}
          </div>
        </Card>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
        <Store className="h-4 w-4 shrink-0" />
        ფასები მოწოდებული კატალოგიდანაა და შეკვეთის მომენტში გადამოწმდება.
      </div>
    </div>
  );
}
