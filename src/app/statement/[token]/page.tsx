import { buyerPage } from "@/components/pay/buyer-page";
import { StatementView } from "@/components/pay/statement-view";
import { publicStatement } from "@/lib/statements";

const page = buyerPage({
  load: publicStatement,
  language: (data) => data.language,
  bucket: "statement-view",
  title: "statement",
  width: "max-w-[52rem]",
  View: StatementView,
});

export const generateMetadata = page.generateMetadata;
export default page.Page;
