import "dotenv/config";
import { execFileSync } from "node:child_process";

export default function setup() {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) throw new Error("TEST_DATABASE_URL is required to run the API tests.");
  process.env.DATABASE_URL = testUrl;
  execFileSync("npx", ["prisma", "migrate", "deploy"], { stdio: "pipe" });
}
