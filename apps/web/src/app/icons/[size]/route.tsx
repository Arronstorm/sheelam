import { ImageResponse } from "next/og";
import { logoImage } from "@/components/logo-image";

// Generates the PWA icons from the logo (no binary files in the repo).
export function generateStaticParams() {
  return [{ size: "192" }, { size: "512" }];
}

export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const size = (await ctx.params).size === "192" ? 192 : 512;
  return new ImageResponse(logoImage(size), { width: size, height: size });
}
