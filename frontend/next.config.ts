import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    domains: ["images.unsplash.com", "res.cloudinary.com"],
  },
  async headers() {
    const privatePage = [
      // Order confirmation URLs carry the order access token: never leak it via Referer, never index/cache
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Cache-Control", value: "no-store" },
    ];
    return [
      { source: "/:path*", headers: [{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }] },
      { source: "/order-confirmation/:path*", headers: privatePage },
      { source: "/owner/:path*", headers: privatePage },
      { source: "/checkout", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
  async rewrites() {
    let rawBackendUrl =
      process.env.BACKEND_INTERNAL_URL ||
      process.env.INTERNAL_BACKEND_URL ||
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      "https://nail-art-studio-seven.vercel.app";

    if (!rawBackendUrl.startsWith("http://") && !rawBackendUrl.startsWith("https://")) {
      rawBackendUrl = "https://nail-art-studio-seven.vercel.app";
    }

    const backendOrigin = rawBackendUrl
      .trim()
      .replace(/\/+$/, "")
      .replace(/\/api\/v1$/, "");

    return [
      {
        source: "/api/v1/:path*",
        destination: `${backendOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
