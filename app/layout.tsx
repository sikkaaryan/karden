import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "./sw-register";
import { RoomInviteListener } from "@/components/room-invite-listener";
import { AudioUnlock } from "@/components/audio-unlock";
import { AppAssetGate } from "@/components/app-asset-gate";

export const metadata: Metadata = { title: "KARDEN — Your Private Game Club", description: "Play, compete and enjoy with your friends. Your private multiplayer game club.", applicationName: "KARDEN", manifest: "/manifest.json", appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "KARDEN" } };
export const viewport: Viewport = { themeColor: "#090b0a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><ServiceWorkerRegister/><RoomInviteListener/><AudioUnlock/><AppAssetGate>{children}</AppAssetGate></body></html>;
}
