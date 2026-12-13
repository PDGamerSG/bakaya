import type { Metadata } from "next";
import { SimulateView } from "@/components/simulate/simulate-view";

export const metadata: Metadata = {
  title: "Outcome simulation",
  description: "Compare chasing invoices by hand with Bakaya’s reminder ladder. Change the assumptions to see how they affect simulated collections.",
  alternates: { canonical: "/simulate" },
};

export default function SimulatePage() {
  return <SimulateView />;
}
