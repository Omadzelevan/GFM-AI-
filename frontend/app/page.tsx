import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Brain,
  Check,
  CreditCard,
  History,
  PiggyBank,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  TrendingDown,
  Users,
  Wallet,
  Zap,
} from "lucide-react";

export const metadata: Metadata = {
  title: { absolute: "GFM AI — Georgian Family Manager AI" },
  description:
    "GFM AI (Georgian Family Manager AI) სწავლობს ოჯახის ჩვევებს, ადარებს ფასებს გადამოწმებულ მაღაზიებში, აკონტროლებს ბიუჯეტს და TBC-ით იხდის. დაიწყე უფასოდ.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "GFM AI — Georgian Family Manager AI",
    description: "ოჯახის ჩვევები, ბიუჯეტი, ფასების შედარება და TBC გადახდები — ერთ AI ასისტენტში.",
    url: "/",
    type: "website",
  },
};

const FEATURES = [
  {
    icon: Brain,
    title: "ოჯახის AI, რომელიც სწავლობს",
    text: "იმახსოვრებს გამეორებად შესყიდვებს, ინტერვალებს და ბრენდებს. წინასწარ გითვლის, რა და როდის ამოიწურება.",
  },
  {
    icon: Wallet,
    title: "ბიუჯეტის კონტროლი",
    text: "თვიური და კვირეული ლიმიტები, ავტონომიური ზღვარი და ყოველი ხარჯის გამჭვირვალე ჟურნალი.",
  },
  {
    icon: TrendingDown,
    title: "ფასთა სხვაობის შემოწმება",
    text: "ერთი კალათა — რამდენიმე მაღაზია. ალგორითმი ითვლის მთლიან ღირებულებას მიტანის ჩათვლით და გიჩვენებთ დაზოგვას.",
  },
  {
    icon: ShieldCheck,
    title: "მხოლოდ გადამოწმებული მაღაზიები",
    text: "უსაფრთხოების firewall ბლოკავს რეცეპტულ მედიკამენტებს, არასანდო მაღაზიებს და საეჭვო ინსტრუქციებს.",
  },
  {
    icon: CreditCard,
    title: "TBC ბარათი და ისტორია",
    text: "ბარათის ბოლო 4 ციფრი, TBC-სტილის გადახდების ისტორია, პარტნიორი მაღაზიები და ხარჯების ანალიზი.",
  },
  {
    icon: Users,
    title: "ოჯახის თანხის მოთხოვნა",
    text: "თუ ბიუჯეტი არ ყოფნის — ერთი დაწკაპუნებით მოითხოვე თანხა ოჯახის წევრისგან. უსაფრთხო გადახდა.",
  },
];

const STEPS = [
  { n: "01", title: "დაარეგისტრირე ოჯახი", text: "შექმენი პროფილი, დაამატე წევრები და დასაწყისი ბიუჯეტი." },
  { n: "02", title: "დაამატე TBC ბარათი", text: "მხოლოდ ბოლო 4 ციფრი ინახება — სრული ბარათის ნომერი არ ინახება." },
  { n: "03", title: "სთხოვე AI-ს კალათა", text: "„ოჯახის ყოველკვირეული შესყიდვა — ბიუჯეტი 250 ₾“ და მიიღე ოპტიმიზებული გეგმა." },
  { n: "04", title: "დაამტკიცე და გადაიხადე", text: "ზღვარზე ზემოთ თანხას ადამიანი ამტკიცებს. გადახდა უსაფრთხოდ სრულდება." },
];

const PLANS = [
  {
    name: "უფასო",
    price: "0 ₾",
    note: "დასაწყებად",
    features: ["1 ოჯახი · 4 წევრამდე", "კვირეული კალათის AI გეგმა", "ფასების შედარება", "ბიუჯეტის კონტროლი"],
    cta: "დაიწყე უფასოდ",
    highlight: false,
  },
  {
    name: "ოჯახი",
    price: "19.90 ₾",
    note: "თვეში · ყველაზე პოპულარული",
    features: ["ყველაფერი უფასოში", "გამეორებადი კალათა", "TBC ბარათი და ისტორია", "პარტნიორი მაღაზიები", "თანხის მოთხოვნები"],
    cta: "აირჩიე ოჯახი",
    highlight: true,
  },
  {
    name: "ოჯახი პლუსი",
    price: "39.90 ₾",
    note: "თვეში · დიდი ოჯახისთვის",
    features: ["ყველაფერი „ოჯახში“", "8 წევრამდე", "პრიორიტეტული მხარდაჭერა", "გაფართოებული უსაფრთხოების ჟურნალი"],
    cta: "აირჩიე პლუსი",
    highlight: false,
  },
];

const FAQ = [
  {
    q: "რეალურ ფულს ხარჯავს?",
    a: "არა. ბარათის სრული ნომერი არ ინახება — მხოლოდ ბოლო 4 ციფრი.",
  },
  {
    q: "როგორ მუშაობს TBC ინტეგრაცია?",
    a: "TBC Checkout-ის დოკუმენტირებული endpoint-ებია გამოყენებული.",
  },
  {
    q: "რას ნიშნავს „ოჯახის AI“ / GFM AI?",
    a: "GFM AI ნიშნავს Georgian Family Manager AI-ს — ქართული ოჯახის მართვის ასისტენტს. ის სწავლობს ოჯახის ისტორიას — რა პროდუქტი რამდენ ხანში იწურება, რომელი ბრენდი ურჩევნიათ — და სთავაზობს კალათას. გადაწყვეტილებას ადამიანი ამტკიცებს.",
  },
  {
    q: "რა ხდება, თუ თანხა არ ყოფნის?",
    a: "სისტემა გთავაზობთ განაწილებას ოჯახის წევრებს შორის და თანხის მოთხოვნის შექმნას. ავტომატური დარიცხვა არ ხდება.",
  },
  {
    q: "მონაცემები სად ინახება?",
    a: "ლოკალურ SQLite ბაზაში. პროდუქციაში საჭიროა დაშიფვრა, წაშლის უფლება და აუდიტის გარე შენახვა.",
  },
];

export default function LandingPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "GFM AI",
    alternateName: "Georgian Family Manager AI",
    applicationCategory: "ShoppingApplication",
    operatingSystem: "Web",
    inLanguage: "ka",
    description:
      "ქართული ოჯახის AI შოპინგ ასისტენტი: ბიუჯეტი, ფასების შედარება, TBC გადახდები და ოჯახის თანხის მოთხოვნები.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "GEL" },
    featureList: FEATURES.map((f) => f.title),
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
              <Sparkles className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-bold tracking-tight">GFM AI</span>
              <span className="block text-[10px] text-slate-500">Georgian Family Manager AI</span>
            </span>
          </Link>
          <nav className="ml-auto hidden items-center gap-6 text-sm text-slate-600 md:flex">
            <a href="#features" className="hover:text-slate-900">შესაძლებლობები</a>
            <a href="#tbc" className="hover:text-slate-900">TBC</a>
            <a href="#how" className="hover:text-slate-900">როგორ მუშაობს</a>
            <a href="#pricing" className="hover:text-slate-900">პაკეტები</a>
            <a href="#faq" className="hover:text-slate-900">FAQ</a>
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <Link href="/login" className="btn-secondary text-xs sm:text-sm">შესვლა</Link>
            <Link href="/register" className="btn-primary text-xs sm:text-sm">
              დაიწყე უფასოდ <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden bg-gradient-to-b from-brand-50/70 via-white to-white">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-100/60 blur-3xl" />
          <div className="pointer-events-none absolute -left-24 top-40 h-72 w-72 rounded-full bg-emerald-100/50 blur-3xl" />
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24 lg:pt-20">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3 py-1 text-[11px] font-medium text-brand-700">
                <BadgeCheck className="h-3.5 w-3.5" /> TBC Checkout · უსაფრთხო გადახდა
              </div>
              <h1 className="mt-4 text-4xl font-bold leading-[1.06] tracking-tight sm:text-5xl lg:text-6xl">
                ოჯახის AI,
                <br />
                რომელიც <span className="text-brand-600">ყიდულობს</span>,
                <br />
                თვლის და ზოგავს.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
                GFM AI სწავლობს თქვენი ოჯახის ჩვევებს, ადარებს ფასებს გადამოწმებულ მაღაზიებში,
                აკონტროლებს ბიუჯეტს და TBC გადახდებს ასრულებს — უსაფრთხოდ და გამჭვირვალედ.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link href="/register" className="btn-primary px-5 py-3 text-sm">
                  შექმენი ოჯახის პროფილი <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/login" className="btn-secondary px-5 py-3 text-sm">
                  სწრაფი შესვლა
                </Link>
              </div>
              <p className="mt-3 text-[11px] text-slate-400">
                რეგისტრაცია უფასოა · ბარათი არ იჭრება
              </p>
              <dl className="mt-8 grid max-w-lg grid-cols-3 gap-3">
                {[
                  ["62.36 ₾", "დაზოგვა"],
                  ["17", "გამეორებადი პროდუქტი"],
                  ["3", "გადამოწმებული მაღაზია"],
                ].map(([v, l]) => (
                  <div key={l} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                    <dt className="text-lg font-bold tabular-nums text-slate-900">{v}</dt>
                    <dd className="text-[10px] leading-4 text-slate-500">{l}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Product card */}
            <div className="relative">
              <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-brand-100/70 to-emerald-100/40 blur-2xl" />
              <div className="relative rounded-[1.6rem] border border-slate-200 bg-white p-5 shadow-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-slate-400">ოჯახის დაშბორდი</p>
                    <p className="text-sm font-bold text-slate-900">ციკლაძეების ოჯახი</p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">ბიუჯეტი ჯდება</span>
                </div>
                <div className="mt-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-700 p-4 text-white">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-white/60">TBC ბარათი</p>
                      <p className="mt-2 font-mono text-sm tracking-widest">•••• •••• •••• 4242</p>
                    </div>
                    <CreditCard className="h-6 w-6 text-white/70" />
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className="text-[9px] text-white/50">მფლობელი</p>
                      <p className="text-[11px] font-medium">NINO TSIKLADZE</p>
                    </div>
                    <p className="font-mono text-[10px] text-white/70">12/29</p>
                  </div>
                </div>
                <div className="mt-4 space-y-3">
                  <div>
                    <div className="mb-1 flex justify-between text-[10px] text-slate-500">
                      <span>კვირეული ბიუჯეტი</span><span>110.58 ₾ / 250 ₾</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100"><div className="h-2 w-[44%] rounded-full bg-brand-500" /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <p className="text-[9px] text-slate-500">დაზოგვა</p>
                      <p className="text-sm font-bold text-emerald-600">62.36 ₾</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <p className="text-[9px] text-slate-500">პარტნიორი მაღაზია</p>
                      <p className="text-sm font-bold text-slate-800">Market24</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-50/60 p-2.5">
                    <Sparkles className="h-4 w-4 text-brand-600" />
                    <p className="text-[10px] leading-4 text-slate-600">AI: „რძე 2 დღეში ამოიწურება — კალათაში დავამატო?“</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">შესაძლებლობები</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">ყველაფერი, რაც ოჯახის შესყიდვებს სჭირდება</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              აგენტი გთავაზობს — ადამიანი წყვეტს. უსაფრთხოების firewall, ბიუჯეტის წესები და აუდიტის ჟურნალი
              ავტომატური გადაწყვეტილებებისგან დამოუკიდებლად მუშაობს.
            </p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <article key={f.title} className="group rounded-2xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-md">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <f.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* TBC */}
        <section id="tbc" className="scroll-mt-20 bg-slate-950 py-16 text-white">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-300">TBC ინტეგრაცია</p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight">ბარათი, ისტორია და პარტნიორები — ერთ სივრცეში</h2>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                დაამატე TBC ბარათი, ნახე გადახდების ისტორია, გააანალიზე რამდენჯერ ყიდულობ
                კონკრეტულ მაღაზიაში და აირჩიე პარტნიორი მაღაზიები. სრული ბარათის ნომერი არასდროს ინახება.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  { icon: CreditCard, text: "TBC ბარათის დამატება — მხოლოდ ბოლო 4 ციფრი" },
                  { icon: History, text: "გადახდების ისტორია და მაღაზიების სიხშირე" },
                  { icon: ShoppingBasket, text: "TBC პარტნიორი მაღაზიები და მიტანის პირობები" },
                  { icon: PiggyBank, text: "ბიუჯეტის ნაკლოვანების განაწილება ოჯახის წევრებზე" },
                ].map((item) => (
                  <li key={item.text} className="flex items-start gap-3 text-sm text-slate-200">
                    <span className="mt-0.5 rounded-lg bg-white/10 p-1.5"><item.icon className="h-4 w-4 text-brand-300" /></span>
                    {item.text}
                  </li>
                ))}
              </ul>
              <Link href="/register" className="btn-primary mt-7">სცადე TBC ჰაბი <ArrowRight className="h-4 w-4" /></Link>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400" /> უსაფრთხო</span>
                <span>GEL · ₾</span>
              </div>
              <div className="mt-4 space-y-2">
                {[
                  ["მარკეტ 24", "5 შესყიდვა", "184.20 ₾"],
                  ["ფრესკო", "3 შესყიდვა", "132.90 ₾"],
                  ["აფთიაქი", "2 შესყიდვა", "48.60 ₾"],
                ].map(([name, count, total]) => (
                  <div key={name} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2.5">
                    <div>
                      <p className="text-xs font-medium">{name}</p>
                      <p className="text-[10px] text-slate-400">{count}</p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums">{total}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-xl border border-brand-400/30 bg-brand-500/10 p-3 text-[11px] leading-5 text-brand-100">
                „თანხა არ ყოფნის“ → სისტემა გთავაზობს განაწილებას და ოჯახის თანხის მოთხოვნას. ავტომატური დარიცხვა არ ხდება.
              </div>
            </div>
          </div>
        </section>

        {/* How */}
        <section id="how" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">როგორ მუშაობს</p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight">4 ნაბიჯი პირველ კალათამდე</h2>
            </div>
            <Link href="/register" className="btn-secondary text-sm">დაიწყე ახლა <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
                <p className="text-xs font-bold text-brand-600">{s.n}</p>
                <h3 className="mt-2 text-sm font-semibold">{s.title}</h3>
                <p className="mt-1 text-xs leading-5 text-slate-600">{s.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Trust */}
        <section className="border-y border-slate-200 bg-slate-50 py-12">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-10 gap-y-4 px-4 text-xs font-medium text-slate-500 sm:px-6">
            <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-600" /> დამოწმებული მაღაზიები</span>
            <span className="flex items-center gap-1.5"><Zap className="h-4 w-4 text-amber-500" /> ადამიანის დამტკიცება</span>
            <span className="flex items-center gap-1.5"><History className="h-4 w-4 text-brand-600" /> აუდიტის ჟურნალი</span>
            <span className="flex items-center gap-1.5"><CreditCard className="h-4 w-4 text-slate-700" /> TBC Checkout</span>
            <span className="flex items-center gap-1.5"><PiggyBank className="h-4 w-4 text-emerald-600" /> ბიუჯეტის ლიმიტები</span>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">პაკეტები</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">გამჭვირვალე თვიური გეგმა</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              უფასოდ დაიწყე, გაიზარდე ოჯახთან ერთად. ნებისმიერ დროს შეგიძლია პაკეტის შეცვლა.
            </p>
          </div>
          <div className="mt-8 grid gap-5 lg:grid-cols-3">
            {PLANS.map((p) => (
              <div
                key={p.name}
                className={`relative rounded-2xl border p-6 ${p.highlight ? "border-brand-500 bg-brand-50/40 shadow-lg" : "border-slate-200 bg-white"}`}
              >
                {p.highlight ? (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand-600 px-3 py-1 text-[10px] font-semibold text-white">
                    რეკომენდებული
                  </span>
                ) : null}
                <h3 className="text-sm font-semibold text-slate-900">{p.name}</h3>
                <p className="mt-2 text-3xl font-bold tracking-tight">{p.price}</p>
                <p className="mt-1 text-[11px] text-slate-500">{p.note}</p>
                <ul className="mt-5 space-y-2">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-xs text-slate-600">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> {f}
                    </li>
                  ))}
                </ul>
                <Link href="/register" className={`mt-6 w-full ${p.highlight ? "btn-primary" : "btn-secondary"}`}>
                  {p.cta}
                </Link>
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-[11px] text-slate-400">
            გამოწერის გადახდა მუშაობს TBC Checkout-ით.
          </p>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-4xl scroll-mt-20 px-4 pb-16 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight">ხშირად დასმული კითხვები</h2>
          <div className="mt-5 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
            {FAQ.map((item) => (
              <details key={item.q} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-slate-800">
                  {item.q}
                  <span className="text-slate-400 transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-xs leading-5 text-slate-600">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 to-brand-700 px-6 py-12 text-center text-white sm:px-12">
            <h2 className="text-3xl font-bold tracking-tight">ოჯახის შესყიდვები — ერთი AI-ს ხელში</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-brand-50">
              შექმენი პროფილი წუთში, დაამატე ბიუჯეტი და ნახე როგორ გამოითვლის GFM AI ოპტიმალურ კალათას.
            </p>
            <Link href="/register" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50">
              დაიწყე უფასოდ <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-xs text-slate-500 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white"><Sparkles className="h-4 w-4" /></span>
            <div>
              <p className="font-semibold text-slate-800">GFM AI</p>
              <p className="text-[10px]">Georgian Family Manager AI</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/login" className="hover:text-slate-800">შესვლა</Link>
            <Link href="/register" className="hover:text-slate-800">რეგისტრაცია</Link>
            <a href="#pricing" className="hover:text-slate-800">პაკეტები</a>
            <a href="#faq" className="hover:text-slate-800">FAQ</a>
          </div>
          <p className="max-w-md text-[10px] leading-4 text-slate-400">
            ყველა ფასი და შეკვეთა მუშავდება TBC Checkout-ით. ეს არ არის სამედიცინო ან იურიდიული რჩევა.
          </p>
        </div>
      </footer>
    </div>
  );
}
