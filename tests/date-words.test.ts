import { describe, expect, it } from "vitest";
import { relativeDate } from "../src/lib/date-words";

// 13 Dec 2026 is a Sunday.
const today = "2026-12-13";

describe("relative promise dates", () => {
  it("reads weekdays, tomorrow, N days and month end in five languages", () => {
    expect(relativeDate("अगले शुक्रवार तक पूरा पैसा दे दूंगा", today)).toBe("2026-12-18");
    expect(relativeDate("agle shukravar tak de dunga", today)).toBe("2026-12-18");
    expect(relativeDate("will pay on Monday", today)).toBe("2026-12-14");
    expect(relativeDate("ରବିବାର ଦେବି", today)).toBe("2026-12-20");
    expect(relativeDate("কাল টাকা পাঠাব", today)).toBe("2026-12-14");
    expect(relativeDate("10 din mein payment kar denge", today)).toBe("2026-12-23");
    expect(relativeDate("month end tak clear kar dunga", today)).toBe("2026-12-31");
  });

  it("ignores day words when the reply is not about paying", () => {
    expect(relativeDate("maal kal kharab nikla", today)).toBeNull();
  });
});

describe("Devanagari promise date from the homepage example", () => {
  it("reads next Friday", () => {
    // 2026-12-13 is a Sunday; the next Friday is 2026-12-18.
    expect(relativeDate("अगले शुक्रवार तक दे दूंगा", "2026-12-13")).toBe("2026-12-18");
  });
});
