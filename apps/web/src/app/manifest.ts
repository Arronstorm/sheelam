import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sheelam: habit tracker",
    short_name: "Sheelam",
    description: "Build good habits, break bad ones.",
    start_url: "/today",
    display: "standalone",
    background_color: "#fafafa",
    theme_color: "#f97316",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
