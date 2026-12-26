import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Chronicle",
    short_name: "Chronicle",
    description:
      "How long did you really work today? A free time tracker with a green square for every day.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fafbfa",
    theme_color: "#0f4a33",
    categories: ["productivity", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: "History", url: "/history" },
      { name: "Analytics", url: "/analytics" },
    ],
  };
}
