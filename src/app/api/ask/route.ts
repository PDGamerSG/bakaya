import { audioFromForm, body, json, rateLimit, route } from "@/lib/api";
import { askBakaya } from "@/lib/ask";
import { HttpError } from "@/lib/repo";
import { AskBody, language as Language, voiceProvider } from "@/lib/schemas";
import { speechToText, textToSpeech, type VoiceProvider } from "@/lib/voice";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Ask Bakaya. JSON { question, language?, speak?, provider? }, or
 * multipart/form-data with `audio` (a voice question), `language`, `speak`.
 * Returns the answer in the owner's language, the tool calls behind it, and
 * spoken audio when asked.
 */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "ask", 20);
  let question: string;
  let lang: string | null = null;
  let speak = false;
  let provider: VoiceProvider | undefined;
  let heard: { transcript: string; language: string | null } | null = null;
  if ((req.headers.get("content-type") || "").startsWith("multipart/form-data")) {
    const { audio, form } = await audioFromForm(req);
    const langField = Language.safeParse(form.get("language"));
    lang = langField.success ? langField.data : null;
    speak = form.get("speak") === "true" || form.get("speak") === "1";
    provider = voiceProvider.safeParse(form.get("provider")).data;
    const typed = (form.get("question") as string | null)?.slice(0, 500) ?? null;
    if (audio) {
      const stt = await speechToText({ feature: "ask.stt", businessId: biz.id }, audio, { language: lang, provider });
      heard = { transcript: stt.transcript, language: stt.language };
      question = stt.transcript;
      lang = lang ?? stt.language;
    } else if (typed) question = typed;
    else throw new HttpError(400, "Send a question or an audio file");
  } else {
    const input = await body(req, AskBody);
    question = input.question;
    lang = input.language ?? null;
    speak = input.speak;
    provider = input.provider;
  }
  if (!question || question.trim().length < 2) throw new HttpError(422, "Could not hear a question. Please try again.");
  const out = await askBakaya(biz, question, lang);
  const audio = speak ? await textToSpeech({ feature: "ask.tts", businessId: biz.id }, out.answer, out.language, { provider }) : null;
  return json({ question, heard, ...out, audio });
});
