import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "შესვლა",
  description: "შედი GFM AI-ში და გააგრძელე ოჯახის ბიუჯეტისა და შესყიდვების მართვა.",
  robots: { index: false, follow: false },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
