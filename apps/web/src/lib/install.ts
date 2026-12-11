"use client";
import { useEffect, useState } from "react";

/** Chrome and Edge (Android, desktop) offer their own install prompt. Catch it early so a button can show it later. */
interface InstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    localStorage.setItem("sheelam:installed", "1");
    listeners.forEach((l) => l());
  });
}

export type Platform = "installed" | "ios-safari" | "ios-other" | "android" | "desktop";

export function detectPlatform(): Platform {
  if (typeof window === "undefined") return "desktop";
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (standalone || localStorage.getItem("sheelam:installed") === "1") return "installed";
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? "ios-other" : "ios-safari";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

export function useInstall() {
  const [platform, setPlatform] = useState<Platform>("desktop");
  const [canPrompt, setCanPrompt] = useState(false);
  useEffect(() => {
    const update = () => { setPlatform(detectPlatform()); setCanPrompt(!!deferred); };
    update();
    listeners.add(update);
    return () => { listeners.delete(update); };
  }, []);
  const prompt = async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    setCanPrompt(false);
    if (outcome === "accepted") localStorage.setItem("sheelam:installed", "1");
    setPlatform(detectPlatform());
    return outcome === "accepted";
  };
  return { platform, canPrompt, prompt };
}
