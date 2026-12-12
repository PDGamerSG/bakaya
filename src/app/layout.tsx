import type { Metadata } from "next";
import { Geist_Mono, Instrument_Sans, Kalam, Noto_Sans_Oriya, Young_Serif } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const display = Young_Serif({ variable: "--font-young-serif", weight: "400", subsets: ["latin"] });
const sans = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });
const hand = Kalam({ variable: "--font-kalam", weight: ["300", "400", "700"], subsets: ["latin", "devanagari"] });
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
      className={`${display.variable} ${sans.variable} ${hand.variable} ${mono.variable} ${oriya.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Toaster theme="light" position="bottom-right" />
      </body>
    </html>
  );
}
