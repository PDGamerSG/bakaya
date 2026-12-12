import type { Metadata } from "next";
import { PortalView } from "@/components/portal/portal-view";

export const metadata: Metadata = { title: "Your invoices", robots: { index: false, follow: false } };

export default async function PortalPage({ params }: PageProps<"/portal/[token]">) {
  const { token } = await params;
  return <PortalView token={token} />;
}
