"use client";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Same origin: /api/auth/* is proxied to the API by next.config.ts
export const authClient = createAuthClient({
  plugins: [inferAdditionalFields({ user: { nameChosen: { type: "boolean", required: false, input: false } } })],
});
export const { useSession, signIn, signUp, signOut } = authClient;
