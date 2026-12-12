import type { Metadata, Viewport } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { ThemeSync } from "@/components/theme";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-outfit",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-fraunces",
  display: "swap",
});

const themeScript = `try{var light=localStorage.getItem("theme")==="light";if(light)document.documentElement.classList.add("light-mode");document.documentElement.style.colorScheme=light?"light":"dark";var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",light?"#f3efe4":"#07141c");}catch(e){}`;

export const metadata: Metadata = {
  title: "Macro desk · Julian Menjivar",
  description:
    "Fed funds, Treasury yields, inflation, labor, and a transparent recession score from public FRED data. Not investment advice.",
  authors: [{ name: "Julian Menjivar", url: "https://julian-menjivar.vercel.app" }],
  applicationName: "Macro desk",
};

export const viewport: Viewport = {
  themeColor: "#07141c",
  colorScheme: "dark light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${outfit.variable} ${fraunces.variable} h-full`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col bg-bg font-sans text-fg antialiased">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
