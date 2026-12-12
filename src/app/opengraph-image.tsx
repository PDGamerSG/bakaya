import { ImageResponse } from "next/og";

export const alt = "Bakaya: get your dues paid";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Link-preview card: the product promise in the khata palette. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#f2f3ec", padding: 72, fontFamily: "serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 56, height: 56, background: "#9b1c1f", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", color: "#fbf6f2", fontSize: 34 }}>₹</div>
          <div style={{ fontSize: 40, color: "#1c2340" }}>bakaya</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 70, lineHeight: 1.05, color: "#1c2340", maxWidth: 1000 }}>The law gives your buyer 45 days. Bakaya makes them keep to it.</div>
          <div style={{ fontSize: 30, color: "#4a5070", maxWidth: 1000 }}>Voice invoices, reminders in Odia, Hindi, Bengali and English, AI calls, and the MSMED Act case ready to file.</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 24, color: "#9b1c1f" }}>
          <span>MSMED Act s.15 · s.16 · s.23</span>
          <span style={{ color: "#4a5070" }}>· HackOdisha 6.0</span>
        </div>
      </div>
    ),
    size,
  );
}
