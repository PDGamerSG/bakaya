import type { Metadata } from "next";
import { CaView } from "@/components/ca/ca-view";

export const metadata: Metadata = { title: "Accountant view", robots: { index: false } };

export default async function CaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <CaView token={token} />;
}
