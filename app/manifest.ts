import type { MetadataRoute } from "next";
export const dynamic = "force-static";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pursuit · Career Intelligence",
    short_name: "Pursuit",
    start_url: "./",
    display: "standalone",
    theme_color: "#101118",
    background_color: "#0b0c11",
    icons: [{ src: "./icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
