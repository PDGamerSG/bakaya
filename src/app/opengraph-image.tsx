import { ImageResponse } from "next/og";
import { MARK_PATH } from "@/components/brand/mark";

export const alt = "Bakaya: get your dues paid";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Link-preview card: the product promise in the khata palette. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#f7f7f5", padding: 72, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="56" height="56" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#2a36b8" /><path fill="#ffffff" d={MARK_PATH} /></svg>
          <div style={{ fontSize: 40, color: "#0d1017" }}>bakaya</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 70, lineHeight: 1.05, color: "#0d1017", maxWidth: 1000 }}>The law gives your buyer 45 days. Bakaya makes them keep to it.</div>
          <div style={{ fontSize: 30, color: "#545966", maxWidth: 1000 }}>Voice invoices, reminders in Odia, Hindi, Bengali and English, AI calls, and the MSMED Act case ready to file.</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 24, color: "#2a36b8" }}>
          <span>MSMED Act s.15 · s.16 · s.23</span>
          <span style={{ color: "#545966" }}>· HackOdisha 6.0</span>
        </div>
      </div>
    ),
    size,
  );
}
