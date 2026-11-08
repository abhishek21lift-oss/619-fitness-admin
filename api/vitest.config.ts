import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [swc.vite({ module: { type: "es6" } })],
  test: {
    environment: "node",
    include: ["test/**/*-spec.ts", "test/**/*.spec.ts", "test/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30000
  }
});
