import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Inter, Manrope, Sora } from "next/font/google";
import { Toaster } from "sonner";
import { ConvexAuthNextjsServerProvider } from "@/lib/convexAuth";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

// Auth cookies make every route request-time.
export const instant = false;

export const metadata: Metadata = {  title: {
    default: "Hospito · Mumbai Emergency Response Network",
    template: "%s · Hospito",
  },
  description:
    "An emergency-response network that matches ambulances to hospitals that can actually treat the patient right now, and pre-alerts the receiving team before arrival.",
  applicationName: "Hospito",
};

export const viewport: Viewport = {
  themeColor: "#252B35",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${inter.variable} ${sora.variable} ${manrope.variable} h-full dark`}>
      <body className="min-h-full antialiased">
        <Suspense>
          <ConvexAuthNextjsServerProvider>
            {children}
          </ConvexAuthNextjsServerProvider>
        </Suspense>
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              borderRadius: "16px",
              border: "1px solid #E2E8F0",
              color: "#17212B",
              background: "#FFFFFF",
              fontFamily: "var(--font-inter)",
            },
          }}
        />
      </body>
    </html>
  );
}
