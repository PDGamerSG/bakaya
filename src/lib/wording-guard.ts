import { interestNotice, spokenDate, templateMessage, type Lang, type Vars } from "./templates";
import type { Stage } from "./ladder";

const scripts = {
  "od-IN": { instruction: "Odia script (ଓଡ଼ିଆ)", letters: /[\u0B00-\u0B7F]/u },
  "hi-IN": { instruction: "Hindi in Devanagari script (हिन्दी)", letters: /[\u0900-\u097F]/u },
  "bn-IN": { instruction: "Bengali script (বাংলা)", letters: /[\u0980-\u09FF]/u },
  "en-IN": { instruction: "English in Latin script", letters: /[a-z]/i },
};

export function languageInstruction(lang: Lang, field: "message" | "reply") {
  return `For the "${field}" field, write only in ${scripts[lang].instruction}. Preserve names, STOP and placeholders exactly. Write the translation in English.`;
}

export function matchesScript(text: string, lang: Lang) {
  // Ignore placeholders, punctuation (including the shared danda), and digits.
  // Allow Latin names and business terms, but never a different Indic script.
  const letters = text.replace(/\{[A-Z_]+\}/g, "").match(/\p{L}/gu) ?? [];
  const expected = scripts[lang].letters;
  return letters.some((c) => expected.test(c)) && letters.every((c) => expected.test(c) || /[a-z]/i.test(c));
}

/** Check model text before inserting any code-owned values. */
export function acceptModelWording(message: string, required: string[]): { ok: boolean; reason: string | null } {
  const missing = required.filter((p) => !message.includes(p));
  if (missing.length) return { ok: false, reason: `missing ${missing.join(", ")}` };
  const stripped = message.normalize("NFKC").replace(/\p{Cf}/gu, "");
  const allowed = required.length ? required : ["{AMOUNT}", "{INVOICE}", "{DUE}", "{PROMISE}"];
  if (/[{}]/.test(allowed.reduce((s, p) => s.replaceAll(p, ""), stripped))) return { ok: false, reason: "unknown placeholder" };
  if (/₹\s*\p{N}|\b(?:rs\.?|inr)\s*\p{N}/iu.test(stripped)) return { ok: false, reason: "wrote its own rupee amount" };
  if (/(?:[a-z]+:\/\/|https?:|www\.|upi:|[\w.-]+@[\w.-]+|[\p{L}\p{N}-]+\.[a-z]{2,}\b)/iu.test(stripped)) return { ok: false, reason: "wrote its own link" };
  const plain = stripped.replace(/\b(?:s\.|sections?)\s*(?:15[–-]16|15|16)\b/gi, "");
  if (/\p{N}/u.test(plain)) return { ok: false, reason: "wrote its own number" };
  if (/\b(?:hundred|thousand|lakhs?|crores?|million|rupees?|tomorrow|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|june|july|august|september|october|november|december)\b|रुपये|हज़?ार|लाख|कल(?=\s|[।,]|$)|টাকা|হাজার|আগামীকাল|ଟଙ୍କା|ହଜାର|ଆସନ୍ତାକାଲି/iu.test(plain)) {
    return { ok: false, reason: "wrote its own amount or date" };
  }
  return { ok: true, reason: null };
}

/** Validate both versions before inserting a single ledger value. */
export function renderReminder(
  draft: { message: string; english: string } | null, stage: Stage, lang: Lang, vars: Vars,
) {
  const values: Record<string, string> = {
    "{AMOUNT}": vars.amount, "{LINK}": vars.link, "{INVOICE}": vars.number, "{DUE}": spokenDate(vars.due, lang),
  };
  const required = Object.keys(values);
  if (stage === "firm_reminder") required.push("{INTEREST}");
  if (!draft || /MSMED|RBI|\bsections?\s+\d/i.test(draft.message + " " + draft.english) ||
      !matchesScript(draft.message, lang) || !matchesScript(draft.english, "en-IN") ||
      !acceptModelWording(draft.message, required).ok || !acceptModelWording(draft.english, required).ok) {
    return { body: templateMessage(stage, lang, vars), english: null };
  }
  const fill = (text: string, language: Lang) => text.replace(/\{[A-Z]+\}/g, (key) =>
    key === "{INTEREST}" ? interestNotice(language, vars) : values[key]);
  return { body: fill(draft.message, lang), english: fill(draft.english, "en-IN") };
}
