"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LANGS, templateMessage } from "@/lib/templates";

const VARS = {
  buyer: "Mahesh Agarwal",
  supplier: "Utkal Handloom Weavers",
  number: "UHW/26-27/041",
  amount: "2,33,100",
  due: "28 Oct 2026",
  link: "bakaya.pallabdas.me/pay/…",
  interest: "5,368.43",
};

const LANG_ATTR: Record<string, string> = { "od-IN": "or", "hi-IN": "hi", "bn-IN": "bn", "en-IN": "en" };

export function LanguagesSection() {
  return (
    <section id="languages" className="border-t border-ink/10 py-24 md:py-32">
      <div className="mx-auto grid max-w-[1200px] grid-cols-[minmax(0,1fr)] gap-12 px-5 md:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div>
          <h2 className="font-display text-[36px] leading-[1.08] tracking-[-0.015em] text-ink md:text-[44px]">
            You speak Odia. Your buyer in Surat reads Hindi.
          </h2>
          <p className="mt-5 max-w-[26rem] text-[17px] leading-[1.65] text-ink-soft">
            Bakaya listens in your language and writes to each buyer in theirs. Every reminder keeps an English copy
            for your records and for the filing.
          </p>
        </div>

        <Tabs defaultValue="hi-IN" className="gap-5">
          <TabsList variant="line" className="h-auto gap-5 border-b border-ink/10 p-0">
            {LANGS.map((l) => (
              <TabsTrigger key={l.code} value={l.code} className="h-10 flex-none px-0 text-[15px]">
                {l.name}
              </TabsTrigger>
            ))}
          </TabsList>
          {LANGS.map((l) => (
            <TabsContent key={l.code} value={l.code} className="pt-2">
              <figure className="max-w-[36rem]">
                <div className="relative rounded-[14px] rounded-tl-[3px] bg-[#fbfcf7] px-5 py-4 shadow-[0_18px_40px_-30px_rgb(28_35_64/0.5)]">
                  <p lang={LANG_ATTR[l.code]} className="text-[17px] leading-[1.7] text-ink">
                    {templateMessage("firm_reminder", l.code, VARS)}
                  </p>
                  <p className="mt-3 text-right text-[12px] text-ink-soft">Firm reminder · day +3 · from your WhatsApp number</p>
                </div>
                {l.code !== "en-IN" && (
                  <figcaption className="mt-4 max-w-[34rem] text-[14px] leading-[1.6] text-ink-soft">
                    <span className="text-ink">English copy:</span> {templateMessage("firm_reminder", "en-IN", VARS)}
                  </figcaption>
                )}
              </figure>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  );
}
