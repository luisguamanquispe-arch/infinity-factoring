import type { Metadata } from "next";
import { Source_Sans_3 } from "next/font/google";
import "./globals.css";

const sans = Source_Sans_3({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "INFINITY FACTORING", template: "%s · INFINITY FACTORING" },
  description: "Plataforma de administración de FLUJO FACTORING S.A.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="h-full">
      <body className={`${sans.className} min-h-full antialiased`}>{children}</body>
    </html>
  );
}
