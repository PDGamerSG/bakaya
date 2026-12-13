import type { Metadata } from "next";
import { LabView } from "@/components/lab/lab-view";

export const metadata: Metadata = { title: "Guard lab", description: "Watch Bakaya say no: real attacks run against the product's own code.", alternates: { canonical: "/lab" } };

export default function LabPage() {
  return <LabView />;
}
