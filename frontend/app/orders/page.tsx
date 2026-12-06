"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  CreditCard,
  FileWarning,
  Package,
  RefreshCcw,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  Wallet,
  XCircle,
} from "lucide-react";
import clsx from "clsx";
import { api, dateKa, money } from "@/lib/api";
import type { Order, OrderSummary } from "@/lib/types";
import { useApp } from "@/components/AppProvider";
import { ApprovalBox } from "@/components/ApprovalBox";
import { Badge, Card, CardHeader, EmptyState, KeyValue, Spinner, StatusBadge } from "@/components/ui";

const FILTERS = [
  { key: "", label: "ყველა" },
  { key: "awaiting_approval", label: "მოლოდინში" },
  { key: "processing", label: "მუშავდება" },
  { key: "completed", label: "დასრულებული" },
  { key: "unknown", label: "უცნობი" },
  { key: "failed", label: "წარუმატებელი" },
  { key: "refunded", label: "დაბრუნებული" },
];

const ISSUE_KINDS = [
  { key: "late_delivery", label: "დაგვიანებული მიტანა" },
  { key: "missing_item", label: "აკლია პროდუქტი" },
  { key: "damaged_item", label: "დაზიანებული პროდუქტი" },
  { key: "wrong_item", label: "არასწორი პროდუქტი" },
  { key: "other", label: "სხვა" },
];

const ISSUE_LABELS: Record<string, string> = Object.fromEntries(ISSUE_KINDS.map((k) => [k.key, k.label]));

const TRACKING_LABELS: Record<string, string> = {
  order_confirmed: "შეკვეთა დადასტურდა",
  payment_verified: "გადახდა დადასტურდა",
  packed: "შეფუთვა",
  out_for_delivery: "კურიერი გზაშია",
  delivery_delayed: "დაგვიანება",
  delivered: "მიწოდებულია",
  package_incomplete: "არასრული შეკვეთა",
};

type StepState = "done" | "current" | "error" | "pending";

function relativeKa(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return dateKa(value);
  const diffMinutes = Math.round((Date.now() - date.getTime()) / 60000);
  const abs = Math.abs(diffMinutes);
  if (abs < 1) return "ახლახან";
  if (abs < 60) return `${abs} წუთის წინ`;
  const hours = Math.round(abs / 60);
  if (hours < 24) return `${hours} საათის წინ`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} დღის წინ`;
  return dateKa(value);
}

function lifecycleSteps(order: Order): { label: string; state: StepState }[] {
  const codes = new Set(order.tracking.map((t) => t.code));
  const delivered = codes.has("delivered") || codes.has("package_incomplete");
  const paid =
    order.status === "completed" ||
    order.status === "refunded" ||
    order.transactions.some((t) => t.status === "succeeded");
  const approvalDone = order.approval_status === "approved" || order.approval_status === "not_required";
  const failed = order.status === "failed";
  const cancelled = order.status === "cancelled";

  const approval: StepState = approvalDone
    ? "done"
    : order.status === "awaiting_approval"
      ? "current"
      : failed || cancelled
        ? "error"
        : "current";
  const payment: StepState = paid
    ? "done"
    : order.status === "processing" || order.status === "unknown"
      ? "current"
      : failed
        ? "error"
        : "pending";
  const delivery: StepState = delivered
    ? "done"
    : codes.has("packed") || codes.has("out_for_delivery") || codes.has("delivery_delayed")
      ? "current"
      : order.status === "completed"
        ? "current"
        : "pending";

  return [
    { label: "შექმნილი", state: "done" },
    { label: approvalDone ? "დამტკიცებული" : "დამტკიცება", state: approval },
    { label: paid ? "გადახდილი" : "გადახდა", state: payment },
    { label: delivered ? "მიწოდებული" : "მიწოდება", state: delivery },
  ];
}

function LifecycleBar({ order }: { order: Order }) {
  const steps = lifecycleSteps(order);
  return (
    <ol className="flex items-center gap-1 border-b border-slate-100 px-5 py-4">
      {steps.map((step, idx) => (
        <li key={step.label} className="flex flex-1 items-center gap-1 last:flex-none">
          <span
            className={clsx(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
              step.state === "done" && "bg-emerald-500 text-white",
              step.state === "current" && "bg-brand-600 text-white ring-4 ring-brand-50",
              step.state === "error" && "bg-rose-500 text-white",
              step.state === "pending" && "bg-slate-100 text-slate-400",
            )}
          >
            {step.state === "done" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : step.state === "error" ? (
              <XCircle className="h-3.5 w-3.5" />
            ) : (
              idx + 1
            )}
          </span>
          <span
            className={clsx(
              "hidden whitespace-nowrap text-[11px] font-medium sm:block",
              step.state === "pending" ? "text-slate-400" : "text-slate-700",
            )}
          >
            {step.label}
          </span>
          {idx < steps.length - 1 ? (
            <span
              className={clsx(
                "mx-1 h-0.5 flex-1 rounded",
                step.state === "done" ? "bg-emerald-300" : step.state === "error" ? "bg-rose-200" : "bg-slate-200",
              )}
            />
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function trackingIcon(code: string) {
  if (code === "delivery_delayed" || code === "package_incomplete") return <AlertTriangle className="h-3.5 w-3.5" />;
  if (code === "out_for_delivery") return <Truck className="h-3.5 w-3.5" />;
  if (code === "packed") return <Package className="h-3.5 w-3.5" />;
  if (code === "delivered") return <CheckCircle2 className="h-3.5 w-3.5" />;
  if (code === "payment_verified") return <CreditCard className="h-3.5 w-3.5" />;
  return <CalendarClock className="h-3.5 w-3.5" />;
}

function trackingTone(code: string) {
  if (code === "package_incomplete") return "bg-rose-50 text-rose-600";
  if (code === "delivery_delayed") return "bg-amber-50 text-amber-700";
  if (code === "delivered") return "bg-emerald-50 text-emerald-600";
  if (code === "out_for_delivery") return "bg-sky-50 text-sky-600";
  return "bg-slate-100 text-slate-500";
}

function Metric({
  label,
  value,
  hint,
  icon,
  tone = "slate",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: ReactNode;
  tone?: "slate" | "brand" | "amber" | "emerald" | "rose";
}) {
  const tones = {
    slate: "bg-slate-100 text-slate-600",
    brand: "bg-brand-50 text-brand-700",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
    rose: "bg-rose-50 text-rose-700",
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <span className={clsx("flex h-8 w-8 items-center justify-center rounded-xl", tones[tone])}>{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-[11px] leading-4 text-slate-500">{hint}</p> : null}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-4 p-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="animate-pulse space-y-2">
          <div className="h-3 w-1/3 rounded bg-slate-100" />
          <div className="h-3 w-2/3 rounded bg-slate-100" />
          <div className="h-3 w-1/4 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export default function OrdersPage() {
  const { bootstrap, userId, notify, refresh } = useApp();
  const [summary, setSummary] = useState<OrderSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issueKind, setIssueKind] = useState("late_delivery");
  const [issueText, setIssueText] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("მომხმარებლის მოთხოვნა");
  const [busy, setBusy] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api<OrderSummary[]>("/orders?brief=1")
      .then((data) => {
        if (!alive) return;
        setSummary(data);
        setError(null);
      })
      .catch((e) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : "შეკვეთები ვერ ჩაიტვირთა");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [userId, reloadKey]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return summary.filter((o) => {
      if (filter && o.status !== filter) return false;
      if (!needle) return true;
      return (
        o.id.toLowerCase().includes(needle) ||
        o.merchant_names.some((name) => name.toLowerCase().includes(needle)) ||
        String(o.total).includes(needle) ||
        (o.last_tracking?.description_ka || "").toLowerCase().includes(needle)
      );
    });
  }, [summary, filter, query]);

  const stats = useMemo(() => {
    const awaiting = summary.filter((o) => o.status === "awaiting_approval").length;
    const active = summary.filter((o) => ["processing", "unknown", "approved", "draft"].includes(o.status)).length;
    const completed = summary.filter((o) => o.status === "completed").length;
    const spend = summary.filter((o) => o.status === "completed").reduce((sum, o) => sum + o.total, 0);
    const withIssues = summary.filter((o) => o.issue_count > 0).length;
    return { awaiting, active, completed, spend, withIssues };
  }, [summary]);

  // Restore the deep-linked order (?order=...) or select the newest one.
  useEffect(() => {
    if (!summary.length) {
      setSelectedId(null);
      return;
    }
    setSelectedId((current) => {
      if (current && summary.some((o) => o.id === current)) return current;
      const fromUrl = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("order") : null;
      return summary.find((o) => o.id === fromUrl)?.id || summary[0].id;
    });
  }, [summary]);

  // Keep the selection inside the visible (filtered/searched) list.
  useEffect(() => {
    if (loading) return;
    setSelectedId((current) => {
      if (filtered.some((o) => o.id === current)) return current;
      return filtered[0]?.id || null;
    });
  }, [filtered, loading]);

  const loadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const data = await api<Order>(`/orders/${id}`);
        setOrder(data);
        setRefundAmount(String(data.total));
      } catch (e) {
        notify({ kind: "error", text: e instanceof Error ? e.message : "დეტალები ვერ ჩაიტვირთა" });
        setOrder(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    if (!selectedId) {
      setOrder(null);
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  async function act(kind: "simulate" | "issue" | "refund" | "verify", extra?: string) {
    if (!order) return;
    setBusy(kind + (extra || ""));
    try {
      let result: any;
      if (kind === "simulate") {
        result = await api(`/orders/${order.id}/simulate-delivery?scenario=${extra}`, { method: "POST" });
        notify({
          kind: "success",
          text: `მიწოდების სიმულაცია: ${extra}. გამოვლენილი პრობლემები: ${result.detected_issues?.length || 0}`,
        });
      } else if (kind === "issue") {
        result = await api(`/orders/${order.id}/report-issue`, {
          method: "POST",
          body: JSON.stringify({ kind: issueKind, description: issueText, evidence: {} }),
        });
        notify({ kind: "info", text: result.report?.message_ka || "განაცხადი დაფიქსირდა." });
        setIssueText("");
      } else if (kind === "refund") {
        const amount = Number(refundAmount);
        if (!Number.isFinite(amount) || amount <= 0) {
          notify({ kind: "error", text: "შეიყვანეთ დაბრუნების სწორი თანხა." });
          return;
        }
        result = await api(`/orders/${order.id}/refund`, {
          method: "POST",
          body: JSON.stringify({ amount, reason: refundReason }),
        });
        notify({
          kind: result.refund?.status === "confirmed" ? "success" : "info",
          text: result.refund?.message_ka || "დაბრუნება დამუშავდა.",
        });
      } else {
        result = await api(`/orders/${order.id}/verify-status`, { method: "POST" });
        notify({ kind: result.verification?.ok ? "success" : "info", text: result.verification?.message_ka || "სტატუსი შემოწმდა." });
      }
      await loadDetail(order.id);
      setReloadKey((key) => key + 1);
      await refresh();
    } catch (e) {
      notify({ kind: "error", text: e instanceof Error ? e.message : "ოპერაცია ვერ შესრულდა." });
    } finally {
      setBusy(null);
    }
  }

  const latestTracking = order?.tracking.length ? order.tracking[order.tracking.length - 1] : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">შეკვეთები და ტრეკინგი</h1>
          <p className="mt-1 text-sm text-slate-500">შეკვეთის სტატუსი, გადახდა, მიწოდება, პრობლემები და დაბრუნება — ერთ ადგილას.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            disabled={loading}
            className="btn-secondary"
            title="სიის განახლება"
          >
            <RefreshCcw className={clsx("h-4 w-4", loading && "animate-spin")} /> განახლება
          </button>
          <Link href="/assistant" className="btn-primary">
            <Package className="h-4 w-4" /> ახალი შეკვეთა
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label="სულ შეკვეთები"
          value={summary.length}
          hint={stats.withIssues ? `${stats.withIssues} შეკვეთას აქვს პრობლემა` : "პრობლემა არ არის"}
          icon={<Package className="h-4 w-4" />}
          tone="brand"
        />
        <Metric
          label="მოლოდინში"
          value={stats.awaiting}
          hint={bootstrap?.identity.can_approve ? "საჭიროებს დამტკიცებას" : "დამტკიცების უფლება არ არის"}
          icon={<ShieldCheck className="h-4 w-4" />}
          tone={stats.awaiting ? "amber" : "slate"}
        />
        <Metric
          label="მიმდინარე"
          value={stats.active}
          hint="მუშავდება ან მოწმდება"
          icon={<Truck className="h-4 w-4" />}
          tone={stats.active ? "brand" : "slate"}
        />
        <Metric
          label="დასრულებული"
          value={stats.completed}
          hint={`${money(stats.spend)} ჯამური ხარჯი`}
          icon={<Wallet className="h-4 w-4" />}
          tone="emerald"
        />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => {
            const count = f.key ? summary.filter((o) => o.status === f.key).length : summary.length;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={clsx(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                  filter === f.key
                    ? "bg-brand-600 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {f.label}
                <span
                  className={clsx(
                    "rounded-full px-1.5 text-[10px] tabular-nums",
                    filter === f.key ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ძებნა: ID, მაღაზია, თანხა…"
            className="input pl-9"
            aria-label="შეკვეთების ძებნა"
          />
        </div>
      </div>

      {error ? <EmptyState title="შეკვეთები ვერ ჩაიტვირთა" hint={error} /> : null}

      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="self-start xl:col-span-2">
          <CardHeader
            title="შეკვეთების სია"
            subtitle={
              loading
                ? "იტვირთება…"
                : query || filter
                  ? `${filtered.length} მოიძებნა ${summary.length}-დან`
                  : `${summary.length} შეკვეთა`
            }
            right={loading ? <RefreshCcw className="h-4 w-4 animate-spin text-slate-400" /> : <Badge tone="slate">{filtered.length}</Badge>}
          />
          {loading && !summary.length ? <ListSkeleton /> : null}
          {!loading && !filtered.length ? (
            <div className="p-4">
              <EmptyState
                title={summary.length ? "ფილტრით ვერაფერი მოიძებნა" : "შეკვეთა არ არის"}
                hint={summary.length ? "შეცვალეთ ფილტრი ან ძებნის ტექსტი." : "გაუშვით ასისტენტი — შეკვეთა ავტომატურად შეიქმნება."}
              />
            </div>
          ) : null}
          <ul className="max-h-[46rem] divide-y divide-slate-100 overflow-auto">
            {filtered.map((o) => {
              const active = selectedId === o.id;
              const hasIssue = o.issue_count > 0;
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(o.id)}
                    className={clsx(
                      "group relative w-full px-4 py-3.5 text-left transition-colors hover:bg-slate-50",
                      active && "bg-brand-50/70",
                    )}
                  >
                    <span
                      className={clsx(
                        "absolute inset-y-0 left-0 w-0.5 transition-colors",
                        active ? "bg-brand-600" : "bg-transparent group-hover:bg-slate-200",
                      )}
                    />
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {o.merchant_names.length ? o.merchant_names.join(", ") : "მაღაზია"}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-400">{o.id}</p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{money(o.total)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={o.status} />
                      <Badge tone="slate">{o.item_count} პროდ.</Badge>
                      {hasIssue ? (
                        <Badge tone="red">
                          <AlertTriangle className="mr-0.5 h-3 w-3" /> {o.issue_count}
                        </Badge>
                      ) : null}
                      {o.refund_count ? <Badge tone="violet">დაბრუნება {o.refund_count}</Badge> : null}
                      <span className="ml-auto text-[10px] text-slate-400">{relativeKa(o.created_at)}</span>
                    </div>
                    {o.last_tracking?.description_ka ? (
                      <p className={clsx("mt-1.5 line-clamp-1 text-[11px]", hasIssue ? "text-rose-600" : "text-slate-500")}>
                        {o.last_tracking.description_ka}
                      </p>
                    ) : o.approval_reasons?.[0] ? (
                      <p className="mt-1.5 line-clamp-1 text-[11px] text-amber-700">{o.approval_reasons[0]}</p>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="space-y-5 xl:col-span-3">
          {detailLoading && !order ? <Spinner label="დეტალები იტვირთება…" /> : null}
          {!detailLoading && !order && !error ? (
            <EmptyState title="აირჩიეთ შეკვეთა" hint="სიიდან აირჩიეთ შეკვეთა დეტალების, ტრეკინგისა და გადახდის სანახავად." />
          ) : null}
          {order ? (
            <>
              <Card>
                <CardHeader
                  title={`შეკვეთა ${order.id}`}
                  subtitle={`${dateKa(order.created_at)} · ${order.merchant_names?.join(", ") || order.merchant_ids.join(", ")}`}
                  right={<StatusBadge status={order.status} />}
                />
                <LifecycleBar order={order} />
                {latestTracking ? (
                  <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-5 py-2.5 text-xs text-slate-600">
                    <Truck className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate">{latestTracking.description_ka}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">{relativeKa(latestTracking.occurred_at)}</span>
                  </div>
                ) : null}
                <div className="grid gap-4 p-4 lg:grid-cols-2">
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        ["ჯამი", money(order.total)],
                        ["პროდუქტები", money(order.items_total)],
                        ["მიწოდება", money(order.delivery_total)],
                        ["პოზიციები", String(order.items.length)],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
                          <p className="text-[10px] font-medium text-slate-500">{label}</p>
                          <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-800">{value}</p>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-xl border border-slate-100 px-3">
                      <KeyValue
                        rows={[
                          ["დამტკიცება", <StatusBadge key="approval" status={order.approval_status} />],
                          ["აღდგენის ცდები", String(order.recovery_count)],
                          ["გადახდის პროვაიდერი", order.transactions[0]?.provider || "—"],
                          ["დასრულდა", order.completed_at ? dateKa(order.completed_at) : "—"],
                        ]}
                      />
                    </div>
                    {order.failure_reason ? (
                      <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">მიზეზი: {order.failure_reason}</p>
                    ) : null}
                    {order.explanation_ka ? (
                      <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">{order.explanation_ka}</p>
                    ) : null}
                  </div>
                  <div>
                    <ApprovalBox
                      order={order}
                      basketId={order.basket_id}
                      onDone={() => {
                        void loadDetail(order.id);
                        setReloadKey((key) => key + 1);
                        void refresh();
                      }}
                    />
                  </div>
                </div>
              </Card>

              <Card>
                <CardHeader
                  title="პროდუქტები"
                  subtitle={`${order.items.length} ერთეული · ${order.merchant_names?.join(", ") || ""}`}
                  right={<Badge tone="blue">{money(order.items_total)}</Badge>}
                />
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>პროდუქტი</th>
                        <th>მაღაზია</th>
                        <th className="text-right">რაოდ.</th>
                        <th className="text-right">ფასი</th>
                        <th className="text-right">ჯამი</th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.items.map((i) => (
                        <tr key={`${i.product_id}-${i.merchant_id}`}>
                          <td>
                            <div className="flex items-center gap-3">
                              <Image
                                src={i.image_url || "/products/pantry.jpg"}
                                alt={i.name_ka}
                                width={40}
                                height={40}
                                className="h-10 w-10 shrink-0 rounded-lg border border-slate-100 object-cover"
                              />
                              <div className="min-w-0">
                                <p className="font-medium text-slate-800">{i.name_ka}</p>
                                <p className="text-[10px] text-slate-400">{i.category_label_ka || i.category}</p>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap text-xs text-slate-600">{i.merchant_name || i.merchant_id}</td>
                          <td className="text-right tabular-nums">{i.quantity}</td>
                          <td className="text-right tabular-nums">{money(i.unit_price)}</td>
                          <td className="text-right font-medium tabular-nums">{money(i.line_total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <div className="grid gap-5 lg:grid-cols-2">
                <Card>
                  <CardHeader
                    title="ტრეკინგი"
                    subtitle={order.tracking.length ? `${order.tracking.length} მოვლენა` : "მოვლენები"}
                    right={<Truck className="h-4 w-4 text-slate-400" />}
                  />
                  {order.tracking.length ? (
                    <ol className="p-4">
                      {[...order.tracking].reverse().map((t, idx) => (
                        <li key={`${t.code}-${idx}`} className="relative flex gap-3 pb-4 last:pb-0">
                          {idx < order.tracking.length - 1 ? (
                            <span className="absolute bottom-0 left-[13px] top-7 w-px bg-slate-200" />
                          ) : null}
                          <span
                            className={clsx(
                              "relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-4 ring-white",
                              trackingTone(t.code),
                            )}
                          >
                            {trackingIcon(t.code)}
                          </span>
                          <div className="min-w-0 pt-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs font-medium text-slate-800">{t.description_ka}</p>
                              {idx === 0 ? <Badge tone="blue">ბოლო</Badge> : null}
                            </div>
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {TRACKING_LABELS[t.code] || t.code} · {relativeKa(t.occurred_at)} ·{" "}
                              {t.verified ? "დადასტურებული" : "მონიშნული"}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <div className="px-4 py-6 text-center text-xs text-slate-400">
                      ტრეკინგი ჯერ არ არის. გადახდის დასრულებისას ავტომატურად შეიქმნება.
                    </div>
                  )}
                  {order.status === "completed" || order.status === "refunded" ? (
                    <div className="border-t border-slate-100 bg-slate-50/50 p-4">
                      <p className="mb-2 text-[11px] font-medium text-slate-600">მიწოდების სიმულაცია (სენდბოქსი)</p>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { key: "normal", label: "ნორმალური" },
                          { key: "late", label: "დაგვიანება" },
                          { key: "missing", label: "არასრული" },
                        ].map((s) => (
                          <button
                            key={s.key}
                            type="button"
                            disabled={busy !== null}
                            onClick={() => act("simulate", s.key)}
                            className="btn-secondary text-xs"
                          >
                            {busy === `simulate${s.key}` ? "…" : s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </Card>

                <Card>
                  <CardHeader
                    title="გადახდები"
                    subtitle="HMAC და იდემპოტენტობა"
                    right={<CircleDollarSign className="h-4 w-4 text-slate-400" />}
                  />
                  {order.transactions.length ? (
                    <ul className="divide-y divide-slate-100">
                      {order.transactions.map((t) => (
                        <li key={t.id} className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={t.status} />
                            <Badge tone={t.is_sandbox ? "amber" : "green"}>{t.is_sandbox ? "სენდბოქსი" : "დადასტურებული"}</Badge>
                            <span className="ml-auto text-sm font-semibold tabular-nums">{money(t.amount)}</span>
                          </div>
                          <p className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
                            <CreditCard className="h-3 w-3" /> {t.provider} · {t.provider_ref}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {t.provider_status} · {t.result_code || "—"} · {dateKa(t.created_at)}
                          </p>
                          {t.status === "unknown" ? (
                            <button
                              type="button"
                              onClick={() => act("verify")}
                              disabled={busy !== null}
                              className="btn-secondary mt-2 text-xs"
                            >
                              <RefreshCcw className="h-3 w-3" /> სტატუსის შემოწმება (ხელახალი გადახდა აკრძალულია)
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="px-4 py-6 text-center text-xs text-slate-400">ტრანზაქცია ჯერ არ არის.</div>
                  )}
                  <div className="border-t border-slate-100 p-4">
                    <p className="mb-2 flex items-center gap-1 text-xs font-medium text-slate-600">
                      <RotateCcw className="h-3.5 w-3.5" /> თანხის დაბრუნება
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={refundAmount}
                        onChange={(e) => setRefundAmount(e.target.value)}
                        className="input w-28"
                        inputMode="decimal"
                        aria-label="თანხა"
                      />
                      <input
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        className="input min-w-40 flex-1"
                        aria-label="მიზეზი"
                      />
                      <button
                        type="button"
                        disabled={!bootstrap?.identity.can_approve || busy !== null || !order.transactions.length}
                        onClick={() => act("refund")}
                        className="btn-secondary text-xs"
                      >
                        {busy === "refund" ? "…" : "დაბრუნება"}
                      </button>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-400">დაბრუნება სრულდება მხოლოდ პროვაიდერის დადასტურების შემდეგ.</p>
                  </div>
                </Card>
              </div>

              <Card>
                <CardHeader
                  title="პრობლემის შეტყობინება"
                  subtitle="მომხმარებლის განაცხადი ≠ დადასტურებული მტკიცებულება"
                  right={<FileWarning className="h-4 w-4 text-slate-400" />}
                />
                <div className="grid gap-3 p-4 sm:grid-cols-[10rem_1fr_auto]">
                  <select
                    value={issueKind}
                    onChange={(e) => setIssueKind(e.target.value)}
                    className="input"
                    aria-label="პრობლემის ტიპი"
                  >
                    {ISSUE_KINDS.map((k) => (
                      <option key={k.key} value={k.key}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                  <input
                    value={issueText}
                    onChange={(e) => setIssueText(e.target.value)}
                    className="input"
                    placeholder="აღწერეთ პრობლემა…"
                    maxLength={1000}
                  />
                  <button type="button" disabled={busy !== null} onClick={() => act("issue")} className="btn-primary text-xs">
                    {busy === "issue" ? "…" : "გაგზავნა"}
                  </button>
                </div>
                {order.issues.length ? (
                  <ul className="divide-y divide-slate-100 border-t border-slate-100">
                    {order.issues.map((i) => (
                      <li key={i.id} className="px-4 py-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={i.confidence === "verified" ? "green" : "amber"}>
                            {i.confidence === "verified" ? "სისტემურად დადასტურებული" : "მომხმარებლის განაცხადი"}
                          </Badge>
                          <StatusBadge status={i.status} />
                          <span className="font-medium text-slate-700">{ISSUE_LABELS[i.kind] || i.kind}</span>
                          <span className="ml-auto text-[10px] text-slate-400">{dateKa(i.detected_at)}</span>
                        </div>
                        <p className="mt-1 text-slate-600">{i.description_ka}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-400">პრობლემა არ არის დაფიქსირებული.</div>
                )}
              </Card>

              {order.refunds.length ? (
                <Card>
                  <CardHeader title="დაბრუნებები" subtitle="პროვაიდერის დადასტურებით" right={<RotateCcw className="h-4 w-4 text-slate-400" />} />
                  <ul className="divide-y divide-slate-100">
                    {order.refunds.map((r) => (
                      <li key={r.id} className="px-4 py-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={r.status} />
                          <Badge tone={r.is_sandbox ? "amber" : "green"}>{r.is_sandbox ? "სენდბოქსი" : "დადასტურებული"}</Badge>
                          <span className="ml-auto font-semibold tabular-nums">{money(r.amount)}</span>
                        </div>
                        <p className="mt-1 text-slate-600">{r.reason}</p>
                        <p className="text-[10px] text-slate-400">
                          {r.provider_ref || "—"} · {dateKa(r.created_at)}{" "}
                          {r.confirmed_at ? `· დადასტურდა ${dateKa(r.confirmed_at)}` : "· დადასტურებას ელოდება"}
                        </p>
                        {Object.keys(r.dispute_package || {}).length ? (
                          <details className="mt-1">
                            <summary className="cursor-pointer text-[11px] text-brand-600">სადავო პაკეტის ნახვა</summary>
                            <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-slate-50 p-2 text-[10px] text-slate-600">
                              {JSON.stringify(r.dispute_package, null, 2)}
                            </pre>
                          </details>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </Card>
              ) : null}

              {order.recovery_notes?.length ? (
                <Card>
                  <CardHeader title="აღდგენის ისტორია" subtitle="Never-Stop Recovery" right={<Clock className="h-4 w-4 text-slate-400" />} />
                  <ul className="divide-y divide-slate-100">
                    {order.recovery_notes.map((n, i) => (
                      <li key={i} className="px-4 py-3 text-xs">
                        <p className="text-slate-700">{n.note_ka}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {n.at} · ცვლილებები: {n.changes.join(", ")} · ახალი ჯამი {money(n.new_total)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </Card>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
