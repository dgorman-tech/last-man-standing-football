import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Last Man Standing",
    short_name: "LMS",
    start_url: "/",
    display: "standalone",
    background_color: "#A9D8EE",
    theme_color: "#A9D8EE",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
