import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Studio Owner",
  robots: { index: false, follow: false },
};

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
