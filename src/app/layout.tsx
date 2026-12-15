import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "TRACE | Fraud Intelligence Platform",
  description: "Reproducible credit-card fraud analytics, detection models, transaction intelligence, and data-quality reporting.",
  applicationName: "TRACE",
  keywords: ["fraud analytics", "credit card fraud", "machine learning", "data quality", "model evaluation"],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1f33",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}