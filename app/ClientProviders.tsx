"use client";

import { LiquidGlassProvider } from "./components/LiquidGlassProvider";
import AuthProvider from "@/app/components/AuthProvider";
import HistoryRetentionRuntime from "./components/HistoryRetentionRuntime";
import { PluginRuntimeProvider } from "@/app/components/plugin-slots/PluginRuntimeProvider";
import { TypographyProvider } from "./components/TypographyProvider";

export default function ClientProviders({ children }: { children: React.ReactNode }) {
  return <AuthProvider><HistoryRetentionRuntime /><TypographyProvider><LiquidGlassProvider><PluginRuntimeProvider>{children}</PluginRuntimeProvider></LiquidGlassProvider></TypographyProvider></AuthProvider>;
}
