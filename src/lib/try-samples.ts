import type { Lang } from "./templates";

/** Sample sentences for the landing "Try it" box. Each one is readable by the no-key rules too. */
export const TRY_SAMPLES: { lang: Lang; label: string; text: string }[] = [
  { lang: "od-IN", label: "Odia", text: "ଶ୍ରୀରାମ ଟେକ୍ସଟାଇଲ୍ସ, ୧୨୦ଟି ସମ୍ବଲପୁରୀ ଶାଢ଼ୀ, ପ୍ରତି ଶାଢ଼ୀ ୧୮୫୦ ଟଙ୍କା, ଜିଏସଟି ୫%, ୩୦ ଦିନ" },
  { lang: "hi-IN", label: "Hindi", text: "श्री राम टेक्सटाइल्स को 200 दुपट्टा 420 रुपये प्रति पीस, जीएसटी 5%, 15 दिन" },
  { lang: "bn-IN", label: "Bengali", text: "ভারত গার্মেন্টস কে ৮০টি তসর শাড়ি, প্রতিটি ৩২০০ টাকা, জিএসটি ৫%" },
  { lang: "en-IN", label: "Hinglish", text: "Puri Saree Emporium ko 60 cotton saree 950 rate pe, GST 5%, 60 din ka udhaar" },
];
