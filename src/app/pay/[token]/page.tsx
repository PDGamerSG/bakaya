import type { Metadata } from "next";
import { PayView } from "@/components/pay/pay-view";

export const metadata: Metadata = { title: "Pay invoice", robots: { index: false, follow: false } };

export default async function PayPage({ params }: PageProps<"/pay/[token]">) {
  const { token } = await params;
  return <PayView token={token} />;
}
