import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PDFChat — Chat with your PDFs",
    short_name: "PDFChat",
    description: "Multi-PDF RAG workspace with grounded answers and page-level citations.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f2f2f7",
    theme_color: "#007aff",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
