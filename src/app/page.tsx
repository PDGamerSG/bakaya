import { Closing, Simulated } from "@/components/landing/closing";
import { Hero } from "@/components/landing/hero";
import { LadderSection } from "@/components/landing/ladder-section";
import { LanguagesSection } from "@/components/landing/languages-section";
import { LawSection } from "@/components/landing/law-section";
import { SiteNav } from "@/components/landing/site-nav";
import { SmoothScroll } from "@/components/landing/smooth-scroll";

export default function Home() {
  return (
    <SmoothScroll>
      <SiteNav />
      <main>
        <Hero />
        <LadderSection />
        <LawSection />
        <LanguagesSection />
        <Simulated />
      </main>
      <Closing />
    </SmoothScroll>
  );
}
