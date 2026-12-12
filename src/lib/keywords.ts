/** Consent keywords. Pure, shared by the reply pipeline and tests. */

/** STOP words that end contact, in the languages Bakaya speaks. Exact match only. */
export function isStopWord(text: string): boolean {
  return /^\s*(stop|unsubscribe|बंद|बंद करो|ବନ୍ଦ|বন্ধ)\s*[.!]?\s*$/i.test(text);
}

/** Opt-in words a buyer can send to start WhatsApp reminders. Exact match only. */
export function isStartWord(text: string): boolean {
  return /^\s*(start|yes|subscribe|opt in)\s*[.!]?\s*$/i.test(text);
}
