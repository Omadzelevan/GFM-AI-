"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Loader2,
  Lock,
  MessageCircle,
  PackageCheck,
  Plus,
  Search,
  Send,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import clsx from "clsx";
import { api, dateKa, getToken, getUserId, money } from "@/lib/api";
import type { AgentRun, Basket, Order, RunStep } from "@/lib/types";
import { useApp } from "@/components/AppProvider";
import { ApprovalBox } from "@/components/ApprovalBox";
import { StatusBadge } from "@/components/ui";

const EXAMPLES = [
  "ოჯახის ყოველკვირეული შესყიდვა — ბიუჯეტი 250 ლარი",
  "თვის პროდუქტები 1500 ლარის ბიუჯეტში, ალკოჰოლის გარეშე",
  "პარაცეტამოლი და ვიტამინები — აფთიაქი",
  "დიაბეტისთვის პროდუქტები, ბავშვებისთვის ჰიგიენა და საყოფაცხოვრებო საშუალებები",
];

const CONDITIONS = ["დიაბეტი", "ბავშვები", "ჰიგიენა", "ვიტამინები", "ალერგია", "ხანდაზმული"];

const STEP_ICONS: Record<string, React.ElementType> = {
  understanding: BrainCircuit,
  history: ClipboardCheck,
  search: Search,
  compare: ShoppingBasket,
  optimize: Sparkles,
  security_check: ShieldCheck,
  recovery: TriangleAlert,
  approval: Lock,
  payment: Wallet,
  verification: PackageCheck,
  done: CheckCircle2,
  chat: MessageCircle,
  clarify: AlertCircle,
  cart: ShoppingBasket,
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text?: string;
  steps?: RunStep[];
  run?: AgentRun | null;
  basket?: Basket | null;
  order?: Order | null;
  firewallChecks?: { rule: string; status: string; message_ka: string }[];
  status?: "running" | "done" | "error";
};

type StoredChatMessage = {
  id: string;
  role: "user" | "assistant";
  text?: string;
  runId?: string | null;
  failed?: boolean;
};

type StoredChat = {
  activeBasketId: string | null;
  messages: StoredChatMessage[];
};

const CHAT_STORAGE_PREFIX = "familyai.assistant.chat.v1";

function chatStorageKey() {
  return `${CHAT_STORAGE_PREFIX}:${getUserId()}`;
}

function readStoredChat(): StoredChat | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(chatStorageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredChat;
    if (!parsed || !Array.isArray(parsed.messages)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredChat(value: StoredChat) {
  if (typeof window === "undefined") return;
  try {
    if (!value.messages.length) {
      window.localStorage.removeItem(chatStorageKey());
      return;
    }
    window.localStorage.setItem(chatStorageKey(), JSON.stringify(value));
  } catch {
    /* ignore storage/quota errors */
  }
}

function stepTone(status: string) {
  if (status === "done") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "running") return "bg-sky-50 text-sky-700 border-sky-200";
  if (status === "waiting") return "bg-amber-50 text-amber-700 border-amber-200";
  if (status === "warning") return "bg-amber-50 text-amber-800 border-amber-200";
  if (status === "blocked") return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-slate-50 text-slate-600 border-slate-200";
}

function checkTone(status: string) {
  if (status === "pass") return "bg-emerald-500";
  if (status === "block") return "bg-rose-500";
  if (status === "approval") return "bg-amber-500";
  return "bg-slate-300";
}

function StepRow({ step }: { step: RunStep }) {
  const Icon = STEP_ICONS[step.key] || ClipboardCheck;
  const checks = (step.data?.checks as { rule: string; status: string; message_ka: string }[] | undefined) || [];
  return (
    <li className="relative pl-9">
      <span
        className={clsx(
          "absolute left-0 top-0 flex h-7 w-7 items-center justify-center rounded-full border",
          stepTone(step.status),
        )}
      >
        {step.status === "running" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" />}
      </span>
      <div className="pb-3">
        <details>
          <summary className="cursor-pointer list-none">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-slate-800">{step.title_ka}</p>
              <StatusBadge status={step.status} />
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-600">{step.detail_ka}</p>
          </summary>
          {checks.length ? (
            <ul className="mt-2 space-y-1.5">
              {checks.map((c) => (
                <li key={c.rule} className="flex items-start gap-2 text-[11px]">
                  <span className={clsx("mt-1 h-1.5 w-1.5 shrink-0 rounded-full", checkTone(c.status))} />
                  <span className="text-slate-600">{c.message_ka}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </details>
      </div>
    </li>
  );
}

function BasketTable({ basket }: { basket: Basket }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <table className="min-w-full divide-y divide-slate-100 text-xs">
        <thead className="bg-slate-50/80">
          <tr>
            <th className="px-3 py-2 text-left font-semibold text-slate-500">პროდუქტი</th>
            <th className="px-3 py-2 text-right font-semibold text-slate-500">რაოდ.</th>
            <th className="px-3 py-2 text-right font-semibold text-slate-500">ფასი</th>
            <th className="px-3 py-2 text-right font-semibold text-slate-500">ჯამი</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {basket.items.map((item) => {
            const subtitle = [item.merchant_name, item.category_label_ka || item.category].filter(Boolean).join(" · ");
            return (
              <tr key={`${item.product_id}-${item.merchant_id}`}>
                <td className="px-3 py-2">
                  <p className="font-medium text-slate-800">{item.name_ka}</p>
                  <p className="text-[10px] text-slate-400">
                    {subtitle}
                    {item.is_essential ? " · აუცილებელი" : ""}
                  </p>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{item.quantity}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(item.unit_price)}</td>
                <td className="px-3 py-2 text-right font-medium tabular-nums">{money(item.line_total)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-slate-50 text-xs">
          <tr>
            <td colSpan={3} className="px-3 py-1.5 text-right text-slate-500">პროდუქტები</td>
            <td className="px-3 py-1.5 text-right tabular-nums">{money(basket.items_total)}</td>
          </tr>
          <tr>
            <td colSpan={3} className="px-3 py-1.5 text-right text-slate-500">მიწოდება</td>
            <td className="px-3 py-1.5 text-right tabular-nums">{money(basket.delivery_total)}</td>
          </tr>
          <tr>
            <td colSpan={3} className="px-3 py-1.5 text-right font-semibold text-slate-700">სულ</td>
            <td className="px-3 py-1.5 text-right font-bold tabular-nums text-slate-900">{money(basket.total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function OrderItemsTable({ items }: { items: Basket["items"] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <table className="min-w-full divide-y divide-slate-100 text-xs">
        <thead className="bg-slate-50/80">
          <tr>
            <th className="px-3 py-2 text-left font-semibold text-slate-500">პროდუქტი</th>
            <th className="px-3 py-2 text-right font-semibold text-slate-500">რაოდ.</th>
            <th className="px-3 py-2 text-right font-semibold text-slate-500">ჯამი</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {items.map((item) => (
            <tr key={`${item.product_id}-${item.merchant_id}`}>
              <td className="px-3 py-2 text-slate-700">{item.name_ka}</td>
              <td className="px-3 py-2 text-right tabular-nums">{item.quantity}</td>
              <td className="px-3 py-2 text-right tabular-nums">{money(item.line_total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Welcome({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-2 pb-6 text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm">
        <Sparkles className="h-7 w-7" />
      </span>
      <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">რით შემიძლია დაგეხმაროთ?</h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
        აღწერეთ ოჯახის შესყიდვა ბუნებრივად — შევადგენ კალათას, შევადარებ ფასებს და დაგეხმარები კალათის შეცვლაშიც.
      </p>
      <div className="mt-6 grid w-full max-w-xl gap-2 sm:grid-cols-2">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => onPick(ex)}
            className="group flex items-start gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-left text-xs leading-5 text-slate-600 transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-slate-900"
          >
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
            <span>{ex}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function AssistantPage() {
  const { bootstrap, refresh, notify } = useApp();
  const [message, setMessage] = useState("");
  const [conditions, setConditions] = useState<string[]>([]);
  const [steps, setSteps] = useState<RunStep[]>([]);
  const [, setRun] = useState<AgentRun | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedOrder, setLoadedOrder] = useState<Order | null>(null);
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [autoPlanning, setAutoPlanning] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [activeBasketId, setActiveBasketId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const abortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hydratedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function restoreChat() {
      const stored = readStoredChat();
      if (stored) {
        const runIds = Array.from(
          new Set(stored.messages.map((m) => m.runId).filter((id): id is string => Boolean(id))),
        );
        const runs = new Map<string, AgentRun>();
        await Promise.all(
          runIds.map(async (id) => {
            try {
              const run = await api<AgentRun>(`/agent/runs/${id}`);
              runs.set(id, run);
            } catch {
              /* run is gone – fall back to the stored text */
            }
          }),
        );
        if (cancelled) return;

        setChat(
          stored.messages.map((m): ChatMessage => {
            if (m.role === "user") {
              return { id: m.id, role: "user", text: m.text || "", status: "done" };
            }
            const run = m.runId ? runs.get(m.runId) || null : null;
            if (!run) {
              return {
                id: m.id,
                role: "assistant",
                text: m.text || "",
                status: m.failed ? "error" : "done",
              };
            }
            const security = (run.steps || []).find((s) => s.key === "security_check");
            const checks =
              (security?.data?.checks as { rule: string; status: string; message_ka: string }[] | undefined) || [];
            return {
              id: m.id,
              role: "assistant",
              status: "done",
              steps: run.steps || [],
              run,
              basket: run.basket || null,
              order: (run.order || null) as Order | null,
              firewallChecks: checks,
            };
          }),
        );
        if (stored.activeBasketId) setActiveBasketId(stored.activeBasketId);
      } else {
        try {
          const res = await api<{ basket: Basket | null }>("/baskets/latest");
          if (!cancelled && res?.basket?.id) setActiveBasketId(res.basket.id);
        } catch {
          /* no previous basket */
        }
      }

      if (!cancelled) {
        hydratedRef.current = true;
        setRestoring(false);
      }
    }

    void restoreChat();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    let visible = chat;
    const last = visible[visible.length - 1];
    if (last?.role === "assistant" && last.status === "running") {
      visible = visible.slice(0, -1);
      if (visible[visible.length - 1]?.role === "user") visible = visible.slice(0, -1);
    }
    writeStoredChat({
      activeBasketId,
      messages: visible.map((m) => ({
        id: m.id,
        role: m.role,
        text:
          m.text ||
          (m.role === "assistant" && typeof m.run?.result?.chat?.reply_ka === "string"
            ? (m.run.result.chat.reply_ka as string)
            : undefined),
        runId: m.run?.id || null,
        failed: m.status === "error",
      })),
    });
  }, [chat, activeBasketId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("order");
    if (!orderId) return;
    setLoadingOrder(true);
    api<Order>(`/orders/${orderId}`)
      .then((o) => setLoadedOrder(o))
      .catch((e) => setError(e instanceof Error ? e.message : "შეკვეთა ვერ ჩაიტვირთა"))
      .finally(() => setLoadingOrder(false));
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat, steps]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [message]);

  function newChat() {
    abortRef.current?.abort();
    setChat([]);
    setSteps([]);
    setRun(null);
    setError(null);
    setMessage("");
    writeStoredChat({ activeBasketId, messages: [] });
  }

  async function runAgent(text: string) {
    if (!text.trim() || running || restoring) return;
    setRunning(true);
    setError(null);
    setSteps([]);
    setRun(null);
    setLoadedOrder(null);

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: text.trim() };
    const assistantId = `a-${Date.now()}`;
    const assistantMsg: ChatMessage = { id: assistantId, role: "assistant", status: "running", steps: [] };
    setChat((prev) => [...prev, userMsg, assistantMsg]);

    const history = chat
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content:
          m.role === "user"
            ? m.text || ""
            : ((m.run?.result as any)?.chat?.reply_ka || m.text || ""),
      }))
      .filter((h) => h.content);

    abortRef.current = new AbortController();
    try {
      const token = getToken();
      const response = await fetch("/api/agent/runs/stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : { "X-User-Id": getUserId() }),
        },
        body: JSON.stringify({ message: text.trim(), basket_id: activeBasketId, history }),
        signal: abortRef.current.signal,
      });
      if (!response.ok || !response.body) {
        throw new Error(`ნაკადი ვერ გაიხსნა (HTTP ${response.status})`);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() || "";
        for (const chunk of chunks) {
          const line = chunk.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          const payload = JSON.parse(line.slice(6));
          if (payload.type === "step") {
            setSteps((prev) => {
              const existing = prev.findIndex((s) => s.key === payload.step.key);
              if (existing >= 0) {
                const copy = [...prev];
                copy[existing] = payload.step;
                return copy;
              }
              return [...prev, payload.step];
            });
            setChat((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      steps: (() => {
                        const existing = (m.steps || []).findIndex((s) => s.key === payload.step.key);
                        if (existing >= 0) {
                          const copy = [...(m.steps || [])];
                          copy[existing] = payload.step;
                          return copy;
                        }
                        return [...(m.steps || []), payload.step];
                      })(),
                    }
                  : m,
              ),
            );
          } else if (payload.type === "result") {
            setRun(payload.run);
            if (payload.run?.basket_id) setActiveBasketId(payload.run.basket_id);
            else if (payload.run?.basket?.id) setActiveBasketId(payload.run.basket.id);
            const basket: Basket | null = payload.run?.basket || null;
            const order: Order | null = payload.run?.order || null;
            const security = (payload.run?.steps || []).find((s: RunStep) => s.key === "security_check");
            const checks = (security?.data?.checks as { rule: string; status: string; message_ka: string }[] | undefined) || [];
            setChat((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, status: "done", run: payload.run, basket, order, firewallChecks: checks }
                  : m,
              ),
            );
            finished = true;
            await refresh();
            if (!payload.run?.result?.chat) {
              notify({ kind: payload.run.status === "completed" ? "success" : "info", text: "აგენტის გაშვება დასრულდა." });
            }
          } else if (payload.type === "error") {
            throw new Error(payload.error?.message || "აგენტის შეცდომა");
          }
        }
      }
      if (!finished) {
        const runs = await api<AgentRun[]>("/agent/runs?limit=1");
        if (runs[0]) setRun(runs[0]);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        const msg = err instanceof Error ? err.message : "აგენტი ვერ გაეშვა.";
        setError(msg);
        setChat((prev) => prev.map((m) => (m.id === assistantId ? { ...m, status: "error", text: msg } : m)));
      }
    } finally {
      setRunning(false);
    }
  }

  async function runAutonomous() {
    if (running || autoPlanning || restoring) return;
    setAutoPlanning(true);
    try {
      const memory = await api<any>("/family/memory");
      const recurring = Array.isArray(memory?.recurring) ? memory.recurring : [];
      const due = [...recurring]
        .sort((a: any, b: any) => (a.due_in_days ?? 99) - (b.due_in_days ?? 99))
        .slice(0, 12)
        .map((r: any) => `${r.name_ka} (${r.avg_quantity ?? 1})`);
      const budget = bootstrap?.budget?.weekly_budget || 250;
      const text = [
        `ოჯახის ყოველკვირეული შესყიდვა — ბიუჯეტი ${budget} ლარი`,
        due.length ? `ხშირად შეძენილი პროდუქტები: ${due.join(", ")}` : "ხშირად შეძენილი პროდუქტების გათვალისწინებით",
        conditions.length ? "ოჯახის მდგომარეობა: " + conditions.join(", ") : "",
      ]
        .filter(Boolean)
        .join("\n");
      await runAgent(text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "ავტომატური კალათის შექმნა ვერ შესრულდა.");
    } finally {
      setAutoPlanning(false);
    }
  }

  function submitMessage() {
    if (running || autoPlanning || restoring) return;
    const text = [message, conditions.length ? "ოჯახის მდგომარეობა: " + conditions.join(", ") : ""].filter(Boolean).join("\n");
    if (!text.trim()) return;
    setMessage("");
    void runAgent(text);
  }

  return (
    <div className="mx-auto flex h-[calc(100dvh-11rem)] min-h-[540px] w-full max-w-3xl flex-col">
      {chat.length ? (
        <div className="flex justify-end pb-1">
          <button
            type="button"
            onClick={newChat}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <Plus className="h-3.5 w-3.5" /> ახალი ჩატი
          </button>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loadedOrder ? (
          <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-800">ჩატვირთული შეკვეთა</p>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>{dateKa(loadedOrder.created_at)}</span>
                <StatusBadge status={loadedOrder.status} />
              </div>
            </div>
            <OrderItemsTable items={loadedOrder.items} />
            <div className="mt-3">
              <ApprovalBox order={loadedOrder} basketId={loadedOrder.basket_id} onDone={() => window.location.reload()} />
            </div>
          </div>
        ) : null}

        {loadingOrder ? <p className="mb-3 text-xs text-slate-500">შეკვეთა იტვირთება…</p> : null}

        {restoring ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
          </div>
        ) : chat.length === 0 ? (
          loadedOrder ? null : <Welcome onPick={setMessage} />
        ) : (
          <div className="space-y-6 px-1 py-2">
            {chat.map((m) => {
              if (m.role === "user") {
                return (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-3xl bg-brand-600 px-4 py-2.5 text-sm leading-6 text-white shadow-sm">
                      {m.text}
                    </div>
                  </div>
                );
              }

              const questions = Array.isArray(m.run?.result?.chat?.questions)
                ? (m.run!.result.chat.questions as string[])
                : [];
              const flagged = (m.firewallChecks || []).filter((c) => c.status === "approval" || c.status === "block");

              return (
                <div key={m.id} className="flex gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-[10px] font-bold text-white">
                    AI
                  </span>
                  <div className="min-w-0 flex-1 space-y-3">
                    {m.status === "running" ? (
                      <div className="flex items-center gap-1.5 py-1">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                      </div>
                    ) : null}

                    {m.status === "error" ? (
                      <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{m.text}</span>
                      </div>
                    ) : null}

                    {m.run?.result?.chat ? (
                      <div className="space-y-2">
                        <p className="whitespace-pre-wrap text-[15px] leading-7 text-slate-800">
                          {String(m.run.result.chat.reply_ka || "")}
                        </p>
                        {questions.length ? (
                          <ul className="space-y-1.5">
                            {questions.map((q) => (
                              <li key={q} className="flex items-start gap-2 text-sm leading-6 text-slate-600">
                                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
                                <span>{q}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ) : null}

                    {m.text && !m.run?.result?.chat && m.status !== "error" ? (
                      <p className="whitespace-pre-wrap text-[15px] leading-7 text-slate-800">{m.text}</p>
                    ) : null}

                    {m.basket ? (
                      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                            <ShoppingBasket className="h-4 w-4 text-brand-600" /> შემოთავაზებული კალათა
                          </p>
                          <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                            {money(m.basket.total)}
                          </span>
                        </div>
                        <BasketTable basket={m.basket} />
                        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                          <div className="rounded-xl bg-slate-50 px-2 py-2">
                            <p className="text-[10px] text-slate-500">დაზოგვა</p>
                            <p className="text-xs font-semibold text-emerald-700">{money(m.basket.savings)}</p>
                          </div>
                          <div className="rounded-xl bg-slate-50 px-2 py-2">
                            <p className="text-[10px] text-slate-500">მიწოდება</p>
                            <p className="text-xs font-semibold text-slate-800">{money(m.basket.delivery_total)}</p>
                          </div>
                          <div className="rounded-xl bg-slate-50 px-2 py-2">
                            <p className="text-[10px] text-slate-500">მაღაზია</p>
                            <p className="truncate text-xs font-semibold text-slate-800">
                              {m.basket.merchant_names?.length ? m.basket.merchant_names.join(", ") : "—"}
                            </p>
                          </div>
                        </div>
                        {m.basket.explanation_ka ? (
                          <p className="mt-3 text-xs leading-5 text-slate-600">{m.basket.explanation_ka}</p>
                        ) : null}
                        {flagged.length ? (
                          <div className="mt-3 space-y-1 rounded-xl bg-amber-50 px-3 py-2">
                            {flagged.map((c) => (
                              <p key={c.rule} className="text-[11px] leading-5 text-amber-800">
                                {c.message_ka}
                              </p>
                            ))}
                          </div>
                        ) : null}
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Link
                            href="/basket"
                            className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                          >
                            კალათის გვერდი
                          </Link>
                          {m.run?.order_id ? (
                            <Link
                              href={`/orders?order=${m.run.order_id}`}
                              className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                            >
                              შეკვეთა
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {m.order ? (
                      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-800">შეკვეთა</p>
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-slate-800">{money(m.order.total)}</span>
                            <StatusBadge status={m.order.status} />
                          </div>
                        </div>
                        <ApprovalBox
                          order={{ ...m.order, approval_reasons: m.order.approval_reasons || [] }}
                          basketId={m.basket?.id}
                          onDone={() => void refresh()}
                        />
                      </div>
                    ) : null}

                    {m.steps && m.steps.length ? (
                      <details className="group rounded-2xl border border-slate-200 bg-slate-50/60 px-3 py-2">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="flex items-center gap-1.5">
                            <ClipboardCheck className="h-3.5 w-3.5" /> აგენტის ნაბიჯები
                          </span>
                          {m.status === "running" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                          )}
                        </summary>
                        <ol className="mt-2 border-l border-slate-200 pl-1">
                          {m.steps.map((s) => (
                            <StepRow key={s.key} step={s} />
                          ))}
                        </ol>
                      </details>
                    ) : null}

                    {m.status === "done" && !m.basket && !m.order && !m.text && !m.run?.result?.chat ? (
                      <p className="text-sm leading-6 text-slate-600">
                        {(m.run?.result as any)?.payment?.message_ka ||
                          (m.run?.result as any)?.plan?.explanation_ka ||
                          "შედეგი მზადაა."}
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>
        )}
      </div>

      <div className="mt-2">
        <details className="mb-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
          <summary className="cursor-pointer list-none">
            ოჯახის მდგომარეობა{conditions.length ? ` · ${conditions.length}` : ""}
          </summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {CONDITIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setConditions((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]))}
                className={clsx(
                  "rounded-full border px-2.5 py-1 text-[11px] transition",
                  conditions.includes(c)
                    ? "border-brand-400 bg-brand-50 text-brand-700"
                    : "border-slate-200 text-slate-600 hover:border-brand-300",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </details>

        <div className="rounded-[1.75rem] border border-slate-200 bg-white p-2 shadow-sm transition focus-within:border-brand-300 focus-within:ring-2 focus-within:ring-brand-500/10">
          <textarea
            ref={textareaRef}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={1}
            maxLength={2000}
            className="max-h-40 w-full resize-none bg-transparent px-3 py-2 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus:outline-none"
            placeholder="მოწერეთ GFM AI-ს…"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submitMessage();
              }
            }}
          />
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => void runAutonomous()}
              disabled={running || autoPlanning || restoring}
              title="შექმენი კალათა ჩვევებიდან"
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
            >
              {autoPlanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">ავტო-კალათა</span>
            </button>
            <button
              type="button"
              onClick={submitMessage}
              disabled={running || restoring || !message.trim() || autoPlanning}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <p className="mt-2 text-center text-[10px] leading-4 text-slate-400">
          GFM AI დემოა — ყველა ფასი, შეკვეთა და გადახდა სენდბოქსშია.
        </p>

        {error ? (
          <div className="mt-2 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </div>
        ) : null}
      </div>
    </div>
  );
}
