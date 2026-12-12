import { buyerPage } from "@/components/pay/buyer-page";
import { PortalView } from "@/components/portal/portal-view";
import { portalView } from "@/lib/portal";

const page = buyerPage({
  load: portalView,
  language: (data) => data.buyer.language,
  bucket: "portal-view",
  title: "invoices",
  width: "max-w-[34rem]",
  View: PortalView,
});

export const generateMetadata = page.generateMetadata;
export default page.Page;
