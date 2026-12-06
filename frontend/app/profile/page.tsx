"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Home,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  User,
  Users,
  Wallet,
} from "lucide-react";
import { api, dateKa, money } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { useApp } from "@/components/AppProvider";
import { Alert, Badge, Card, CardHeader, Spinner } from "@/components/ui";

const ROLE_KA: Record<string, string> = {
  owner: "მფლობელი",
  adult: "უფროსი",
  teen: "მოზარდი",
  child: "ბავშვი",
};

const DELIVERY_WINDOWS = [
  "09:00 – 12:00",
  "12:00 – 15:00",
  "15:00 – 18:00",
  "18:00 – 21:00",
  "მოქნილი — ნებისმიერ დროს",
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

export default function ProfilePage() {
  const { refresh, notify } = useApp();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [entrance, setEntrance] = useState("");
  const [floor, setFloor] = useState("");
  const [apartment, setApartment] = useState("");
  const [window, setWindow] = useState("");
  const [courierNote, setCourierNote] = useState("");

  function applyProfile(p: Profile) {
    setProfile(p);
    setFullName(p.user.full_name);
    setPhone(p.contact.phone);
    setCity(p.contact.city);
    setAddressLine(p.contact.address_line);
    setEntrance(p.contact.entrance);
    setFloor(p.contact.floor);
    setApartment(p.contact.apartment);
    setWindow(p.contact.preferred_delivery_window);
    setCourierNote(p.contact.courier_note);
  }

  useEffect(() => {
    let cancelled = false;
    api<Profile>("/profile")
      .then((p) => {
        if (!cancelled) applyProfile(p);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "პროფილი ვერ ჩაიტვირთა.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await api<Profile>("/profile", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: fullName,
          phone,
          city,
          address_line: addressLine,
          entrance,
          floor,
          apartment,
          preferred_delivery_window: window,
          courier_note: courierNote,
        }),
      });
      applyProfile(updated);
      setSaved(true);
      notify({ kind: "success", text: "პროფილი შენახულია." });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "პროფილი ვერ შეინახა.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner label="პროფილი იტვირთება…" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-2xl">
        <Alert tone="error" title="პროფილი ვერ ჩაიტვირთა">
          {error || "სცადეთ გვერდის განახლება."}
        </Alert>
      </div>
    );
  }

  const deliveryOptions = DELIVERY_WINDOWS.includes(window) || !window ? DELIVERY_WINDOWS : [window, ...DELIVERY_WINDOWS];
  const plan = profile.subscription;

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-lg font-semibold text-white shadow-sm">
              {initials(profile.user.full_name) || <User className="h-6 w-6" />}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold text-slate-900">{profile.user.full_name}</h1>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500">
                <Mail className="h-3.5 w-3.5 shrink-0" /> {profile.user.email}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Badge tone={profile.user.is_owner ? "violet" : "slate"}>{ROLE_KA[profile.user.role] || profile.user.role}</Badge>
                {profile.user.can_approve ? <Badge tone="green">დამტკიცების უფლება</Badge> : null}
                <Badge tone="blue">{profile.family.name}</Badge>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center sm:w-56">
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <p className="text-[10px] text-slate-500">შეკვეთები</p>
              <p className="text-sm font-semibold text-slate-800">{profile.stats.orders_total}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <p className="text-[10px] text-slate-500">ოჯახის წევრები</p>
              <p className="text-sm font-semibold text-slate-800">{profile.family.members_count}</p>
            </div>
          </div>
        </div>
      </Card>

      {error ? (
        <Alert tone="error" title="შეცდომა">
          {error}
        </Alert>
      ) : null}
      {saved ? (
        <Alert tone="success" title="შენახულია">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" /> ცვლილებები წარმატებით შეინახა.
          </span>
        </Alert>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="პირადი ინფორმაცია" subtitle="სახელი და საკონტაქტო მონაცემები" />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <User className="h-3.5 w-3.5" /> სახელი და გვარი
                </span>
                <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} />
              </label>
              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <Mail className="h-3.5 w-3.5" /> ელფოსტა
                </span>
                <input className="input bg-slate-50 text-slate-500" value={profile.user.email} readOnly disabled />
              </label>
              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <Phone className="h-3.5 w-3.5" /> ტელეფონის ნომერი
                </span>
                <input
                  className="input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+995 5xx xx xx xx"
                  inputMode="tel"
                  maxLength={40}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <MapPin className="h-3.5 w-3.5" /> ქალაქი
                </span>
                <input className="input" value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} />
              </label>
            </div>
          </Card>

          <Card>
            <CardHeader title="მისამართი" subtitle="სად მივიტანოთ შეკვეთა" right={<Home className="h-5 w-5 text-slate-400" />} />
            <div className="space-y-4 p-5">
              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <MapPin className="h-3.5 w-3.5" /> ქუჩა, კორპუსი
                </span>
                <textarea
                  className="input min-h-[70px] resize-y"
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="მაგ. ვაჟა-ფშაველას გამზირი 45, კორპუსი 2"
                  maxLength={500}
                />
              </label>
              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <Building2 className="h-3.5 w-3.5" /> სადარბაზო
                  </span>
                  <input className="input" value={entrance} onChange={(e) => setEntrance(e.target.value)} maxLength={20} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-600">სართული</span>
                  <input className="input" value={floor} onChange={(e) => setFloor(e.target.value)} maxLength={20} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-600">ბინა</span>
                  <input className="input" value={apartment} onChange={(e) => setApartment(e.target.value)} maxLength={20} />
                </label>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="კურიერი და მიწოდება"
              subtitle="როდის მოვიდეს კურიერი და რა უნდა იცოდეს"
              right={<Clock className="h-5 w-5 text-slate-400" />}
            />
            <div className="space-y-4 p-5">
              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <Clock className="h-3.5 w-3.5" /> სასურველი დროის ინტერვალი
                </span>
                <select className="input" value={window} onChange={(e) => setWindow(e.target.value)}>
                  <option value="">აირჩიე დრო</option>
                  {deliveryOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">დამატებითი ინსტრუქცია კურიერისთვის</span>
                <textarea
                  className="input min-h-[80px] resize-y"
                  value={courierNote}
                  onChange={(e) => setCourierNote(e.target.value)}
                  placeholder="მაგ. დარეკეთ ჩამოსვლამდე 10 წუთით ადრე; დატოვეთ კართან, თუ არავინ არის."
                  maxLength={500}
                />
              </label>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-slate-400">
              ბოლო განახლება: {dateKa(profile.contact.updated_at)}
            </p>
            <button type="button" onClick={() => void save()} disabled={saving} className="btn-primary">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              შენახვა
            </button>
          </div>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="პაკეტი" subtitle="მიმდინარე გამოწერა" right={<Wallet className="h-5 w-5 text-slate-400" />} />
            <div className="space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">{plan.plan_name_ka}</p>
                <Badge tone={plan.plan_id === "free" ? "slate" : "violet"}>
                  {plan.price > 0 ? `${money(plan.price)} / თვე` : "უფასო"}
                </Badge>
              </div>
              <p className="text-xs leading-5 text-slate-500">
                {plan.renews_at ? `განახლდება: ${dateKa(plan.renews_at)}` : "განახლების თარიღი არ არის მითითებული."}
              </p>
              <Link href="/plans" className="btn-secondary w-full">
                პაკეტების ნახვა
              </Link>
            </div>
          </Card>

          <Card>
            <CardHeader title="გადახდის ბარათი" subtitle="ნაგულისხმევი ბარათი" right={<CreditCard className="h-5 w-5 text-slate-400" />} />
            <div className="space-y-3 p-5">
              {profile.default_card ? (
                <>
                  <p className="font-mono text-sm tracking-wider text-slate-800">{profile.default_card.masked}</p>
                  <p className="text-xs text-slate-500">
                    {profile.default_card.holder_name} · {String(profile.default_card.expiry_month).padStart(2, "0")}/
                    {profile.default_card.expiry_year}
                  </p>
                  <Badge tone="green">სენდბოქსი</Badge>
                </>
              ) : (
                <p className="text-xs text-slate-500">ბარათი ჯერ არ არის დამატებული.</p>
              )}
              <Link href="/tbc" className="btn-secondary w-full">
                ბარათების მართვა
              </Link>
            </div>
          </Card>

          <Card>
            <CardHeader title="ოჯახი" subtitle="ოჯახის პარამეტრები" right={<Users className="h-5 w-5 text-slate-400" />} />
            <div className="space-y-2 p-5 text-sm">
              <p className="font-semibold text-slate-900">{profile.family.name}</p>
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <MapPin className="h-3.5 w-3.5" /> {profile.family.city} · {profile.family.members_count} წევრი
              </p>
              <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5" /> პროფილი და მიმოწერა დაცულია
              </p>
              <Link href="/family" className="btn-secondary w-full">
                ოჯახის მართვა
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
