import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "24x7 Lumenous",
    short_name: "Lumenous",
    description: "Read public-domain Bibles, with a careful study aid.",
    start_url: "/read",
    scope: "/",
    display: "standalone",
    background_color: "#f6f1e7",
    theme_color: "#7a1f2b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
