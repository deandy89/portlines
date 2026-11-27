import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Portline — Less paperwork. More progress. Across borders.", template: "%s · Portline" },
  description:
    "Portline brings trade documents, container tracking and sample conversations together for exporters and international buyers — with built-in MCP and AI agent connectivity.",
};

export const viewport: Viewport = { themeColor: "#F6F8FA" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
