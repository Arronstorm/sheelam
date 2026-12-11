import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as webpush from "web-push";

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushPayload {
  title: string;
  body: string;
  /** Page to open when the notification is tapped */
  url?: string;
  /** Notifications with the same tag replace each other */
  tag?: string;
}

export interface PushSender {
  publicKey: string;
  /** Resolves `gone: true` when the subscription no longer exists and should be deleted. */
  send(target: PushTarget, payload: PushPayload): Promise<{ ok: boolean; gone: boolean }>;
}

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

/**
 * VAPID keys from the environment, or (for local development) generated once
 * and kept in `.data/vapid.json` so existing subscriptions keep working.
 */
export function loadVapidKeys(env: { publicKey?: string; privateKey?: string }, dataDir = path.resolve(process.cwd(), ".data")): VapidKeys {
  if (env.publicKey && env.privateKey) return { publicKey: env.publicKey, privateKey: env.privateKey };
  const file = path.join(dataDir, "vapid.json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as VapidKeys;
  const keys = webpush.generateVAPIDKeys();
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(file, JSON.stringify(keys, null, 2), { mode: 0o600 });
  return keys;
}

export function createWebPushSender(keys: VapidKeys, subject: string): PushSender {
  webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
  return {
    publicKey: keys.publicKey,
    async send(target, payload) {
      try {
        await webpush.sendNotification(target, JSON.stringify(payload), { TTL: 60 * 60, urgency: "normal" });
        return { ok: true, gone: false };
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) return { ok: false, gone: true };
        console.error("Push failed:", status ?? (err as Error).message);
        return { ok: false, gone: false };
      }
    },
  };
}
