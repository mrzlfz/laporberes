import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "LaporBeres — from citizen report to resolved case",
  description:
    "Turn a citizen's photo and voice note into a verified, routed, trackable public-service case.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            Lapor<span>Beres</span>
          </Link>
          <nav>
            <Link href="/">Report</Link>
            <Link href="/officer">Officer queue</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="footer">
          Hackathon prototype. Demo district, synthetic reports, no real citizen
          data. AI drafts are always approved by an officer before publication.
        </footer>
      </body>
    </html>
  );
}
