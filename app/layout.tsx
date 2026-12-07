import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "MESS MATE — know what's on the plate",
    template: "%s · MESS MATE",
  },
  description:
    "Daily mess menus, honest ratings and a direct line to the mess secretary — for hostel students and the people who run the kitchen.",
};

export const viewport: Viewport = {
  themeColor: "#fff8ea",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;600;700;800&family=Nunito:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-cream-100 text-cocoa-900">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
