import { ImageResponse } from "next/og";
import { logoImage } from "@/components/logo-image";

// The icon iPhone uses when Sheelam is added to the Home Screen.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(logoImage(180), size);
}
