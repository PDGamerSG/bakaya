import type { Metadata } from "next";
import { Geist, Geist_Mono, Noto_Sans_Oriya } from "next/font/google";
import { NavTracker } from "@/components/brand/back-link";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const sans = Geist({ variable: "--font-geist", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const oriya = Noto_Sans_Oriya({ variable: "--font-oriya", subsets: ["oriya"] });

const DESCRIPTION =
  "Speak a sale in Odia, Hindi, Bengali or English. Bakaya writes the invoice, sends the reminders and prepares the MSMED Act case when a buyer does not pay.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "https://bakaya.pallabdas.me"),
  title: { default: "Bakaya: get your dues paid", template: "%s · Bakaya" },
  description: DESCRIPTION,
  openGraph: { title: "Bakaya: get your dues paid", description: DESCRIPTION, siteName: "Bakaya", type: "website", locale: "en_IN" },
  twitter: { card: "summary_large_image", title: "Bakaya: get your dues paid", description: DESCRIPTION },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${mono.variable} ${oriya.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">
        <NavTracker />
        {children}
        <Toaster theme="light" position="bottom-right" />
      </body>
    </html>
  );
}
