import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [swc.vite({ module: { type: "es6" } })],
  test: {
    environment: "node",
    include: ["test/**/*-spec.ts", "test/**/*.spec.ts", "test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30000,
    // Each e2e beforeEach resets the whole test DB; 10s is too tight under load.
    hookTimeout: 30000
  }
});
