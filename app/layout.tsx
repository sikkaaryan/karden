import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "./sw-register";
export const metadata: Metadata = { title: "PLAYROOM — Your Private Game Club", description: "Good games. Better together. Your private multiplayer game club.", applicationName: "PLAYROOM", manifest: "/manifest.json", appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "PLAYROOM" } };
export const viewport: Viewport = { themeColor: "#111426", width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body><ServiceWorkerRegister/>{children}</body></html>; }
