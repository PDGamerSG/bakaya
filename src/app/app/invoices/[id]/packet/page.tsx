import type { Metadata } from "next";
import { PacketView } from "@/components/docs/packet-view";
import { PrintStyles } from "@/components/docs/print-styles";

export const metadata: Metadata = { title: "ODR filing packet" };

export default async function PacketPage({ params }: PageProps<"/app/invoices/[id]/packet">) {
  const { id } = await params;
  return (
    <>
      <PrintStyles />
      <PacketView id={id} />
    </>
  );
}
