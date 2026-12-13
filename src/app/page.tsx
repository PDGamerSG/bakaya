import { Closing, Simulated } from "@/components/landing/closing";
import { FeaturesSection, HowBuiltSection } from "@/components/landing/features-section";
import { CompareSection, JudgeStrip } from "@/components/landing/judge-strip";
import { Hero } from "@/components/landing/hero";
import { LadderSection } from "@/components/landing/ladder-section";
import { LanguagesSection } from "@/components/landing/languages-section";
import { LawSection } from "@/components/landing/law-section";
import { SiteNav } from "@/components/landing/site-nav";
import { SmoothScroll } from "@/components/landing/smooth-scroll";
import { TryIt } from "@/components/landing/try-it";
import type { Metadata } from "next";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return (
    <SmoothScroll>
      <SiteNav />
      <main>
        <Hero />
        <TryIt />
        <JudgeStrip />
        <LadderSection />
        <FeaturesSection />
        <LawSection />
        <LanguagesSection />
        <CompareSection />
        <HowBuiltSection />
        <Simulated />
      </main>
      <Closing />
    </SmoothScroll>
  );
}
