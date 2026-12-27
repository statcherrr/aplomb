/** @type {import('next').NextConfig} */
import { wgslTurbopackRule } from "@vgpu/wgsl/next";

const nextConfig = {
  devIndicators: {
    position: "top-left",
  },
  turbopack: {
    rules: {
      "*.wgsl": wgslTurbopackRule(),
    },
  },
}
export default nextConfig