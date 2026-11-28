import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@alkawari/core", "@alkawari/planner"],
};

export default config;
