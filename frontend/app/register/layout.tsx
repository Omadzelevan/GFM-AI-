import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "რეგისტრაცია",
  description: "შექმენი GFM AI-ის ოჯახის პროფილი, დაამატე ბიუჯეტი და დაიწყე ჭკვიანი შესყიდვები.",
  robots: { index: false, follow: false },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
