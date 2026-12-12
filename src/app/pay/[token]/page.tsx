import { buyerPage } from "@/components/pay/buyer-page";
import { PayView } from "@/components/pay/pay-view";
import { payView } from "@/lib/pay-page";

const page = buyerPage({
  load: payView,
  language: (data) => data.invoice.language,
  bucket: "pay-view",
  title: "invoice",
  width: "max-w-[30rem]",
  View: PayView,
});

export const generateMetadata = page.generateMetadata;
export default page.Page;
