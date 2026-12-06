import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { AppShell } from "@/components/AppShell";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "GFM AI — Georgian Family Manager AI",
    template: "%s · GFM AI",
  },
  description:
    "GFM AI (Georgian Family Manager AI) არის ქართული ოჯახის ავტონომიური შოპინგ ასისტენტი: სწავლობს ოჯახის ჩვევებს, ადარებს ფასებს გადამოწმებულ მაღაზიებში, აკონტროლებს ბიუჯეტს და უსაფრთხოდ იხდის TBC-ით.",
  keywords: [
    "ოჯახის AI",
    "საყიდლების ასისტენტი",
    "GFM AI",
    "Georgian Family Manager AI",
    "TBC",
    "TBC Checkout",
    "ბიუჯეტის კონტროლი",
    "ფასების შედარება",
    "ონლაინ შოპინგი საქართველო",
    "ქართული AI",
  ],
  authors: [{ name: "GFM AI" }],
  creator: "GFM AI",
  applicationName: "GFM AI",
  category: "shopping",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "ka_GE",
    url: "/",
    siteName: "GFM AI",
    title: "GFM AI — Georgian Family Manager AI",
    description:
      "ოჯახის ჩვევები, ბიუჯეტი, ფასების შედარება და TBC გადახდები — ერთ AI ასისტენტში.",
    images: [{ url: "/og.svg", width: 1200, height: 630, alt: "GFM AI — ოჯახის ავტონომიური შოპინგი" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "GFM AI — Georgian Family Manager AI",
    description: "ბიუჯეტი, ფასების შედარება, TBC გადახდები და ოჯახის თანხის მოთხოვნები.",
    images: ["/og.svg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1668b8",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ka">
      <body>
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
