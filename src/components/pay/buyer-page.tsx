import { cache, type ComponentType } from "react";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { rateLimit } from "@/lib/api";
import { buyerLanguage, t, type BuyerKey } from "@/lib/buyer-i18n";
import { HttpError } from "@/lib/repo";
import { BuyerFrame } from "./buyer-frame";

type Props = PageProps<"/pay/[token]" | "/portal/[token]" | "/statement/[token]">;

/** Share a single token lookup between metadata and the page, scoped to this request. */
export function buyerPage<T>({
  load, language, bucket, title, width, View,
}: {
  load: (token: string) => Promise<T>;
  language: (data: T) => string;
  bucket: string;
  title: BuyerKey;
  width: string;
  View: ComponentType<{ token: string; data: T }>;
}) {
  const read = cache(async (token: string, override?: string) => {
    const requestHeaders = await headers();
    try {
      rateLimit({ headers: requestHeaders }, bucket, 60);
      const data = await load(token);
      return { token, data, lang: buyerLanguage(override ?? language(data)) };
    } catch (err) {
      if (!(err instanceof HttpError)) console.error(err);
      const key: BuyerKey = err instanceof HttpError && err.status === 404 ? "invalid" : "error";
      return { token, data: null, lang: buyerLanguage(override), error: key };
    }
  });

  async function resolve({ params, searchParams }: Props) {
    const { lang } = await searchParams;
    return read((await params).token, Array.isArray(lang) ? lang[0] : lang);
  }

  async function generateMetadata(props: Props): Promise<Metadata> {
    const { lang } = await resolve(props);
    return { title: t(lang, title), robots: { index: false, follow: false } };
  }

  async function Page(props: Props) {
    const { token, data, lang, error } = await resolve(props);
    return (
      <BuyerFrame lang={lang} width={width}>
        {data ? <View key={token} token={token} data={data} /> : <p role="alert">{t(lang, error ?? "error")}</p>}
      </BuyerFrame>
    );
  }

  return { Page, generateMetadata };
}
