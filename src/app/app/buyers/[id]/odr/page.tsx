import type { Metadata } from "next";
import { OdrView } from "@/components/docs/odr-view";
import { PrintStyles } from "@/components/docs/print-styles";

export const metadata: Metadata = { title: "ODR application" };

export default async function OdrPage({ params }: PageProps<"/app/buyers/[id]/odr">) {
  const { id } = await params;
  return (
    <>
      <PrintStyles />
      <OdrView buyerId={id} />
    </>
  );
}
