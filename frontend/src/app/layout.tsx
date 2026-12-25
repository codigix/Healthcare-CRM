import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import ClientLayout from "@/components/Layout/ClientLayout";
import MedixProAI from "@/components/MedixProAI";
import { ThemeProvider } from "@/components/ThemeProvider";

// Public Sans is kept in the project: downloading it from Google during a build made a deployment fail.
const publicSans = localFont({
 src: "./fonts/public-sans-latin.woff2",
 weight: "400 700",
 variable: "--font-public-sans",
});

// Only the other characters, such as the rupee sign.
const publicSansExt = localFont({
 src: "./fonts/public-sans-latin-ext.woff2",
 weight: "400 700",
 variable: "--font-public-sans-ext",
 preload: false,
 adjustFontFallback: false,
 declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

export const metadata: Metadata = {
 title: "MedixPro - Medical Admin Dashboard",
 description: "Professional Medical Admin Dashboard",
};

export const dynamic = "force-dynamic";

export default function RootLayout({
 children,
}: {
 children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${publicSans.variable} ${publicSansExt.variable}`} suppressHydrationWarning>
      <body className="bg-background text-foreground light" suppressHydrationWarning>
        {/* Light is the default, so the very first paint is already light. This runs before anything is drawn and only switches to dark when the user saved dark. */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('theme')==='dark')document.body.classList.remove('light')}catch(e){}" }} />
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          <ClientLayout>
            {children}
          </ClientLayout>
          <MedixProAI />
        </ThemeProvider>
      </body>
    </html>
  );
}
