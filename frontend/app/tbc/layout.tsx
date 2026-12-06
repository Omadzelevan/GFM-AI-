import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "TBC ჰაბი",
  description: "TBC ბარათი, გადახდების ისტორია, პარტნიორი მაღაზიები და ბიუჯეტის განაწილება.",
  robots: { index: false, follow: false },
};

export default function TbcLayout({ children }: { children: React.ReactNode }) {
  return children;
}
