import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "WCGTX PDF Master",
  description: "Professional PDF viewer, editor, annotator, signer and form filler.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
