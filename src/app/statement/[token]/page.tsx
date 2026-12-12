import type { Metadata } from "next";
import { StatementView } from "@/components/pay/statement-view";

export const metadata: Metadata = { title: "Confirm your balance", robots: { index: false, follow: false } };

export default async function StatementPage({ params }: PageProps<"/statement/[token]">) {
  const { token } = await params;
  return <StatementView token={token} />;
}
