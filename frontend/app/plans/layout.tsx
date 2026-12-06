import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "სატარიფო პაკეტები",
  description: "GFM AI-ის თვიური პაკეტები: უფასო, ოჯახი და ოჯახი პლუსი.",
  robots: { index: false, follow: false },
};

export default function PlansLayout({ children }: { children: React.ReactNode }) {
  return children;
}
