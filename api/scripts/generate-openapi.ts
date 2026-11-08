import "dotenv/config";
import "reflect-metadata";
import fs from "node:fs";
import path from "node:path";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../src/app.module.js";
import { configureApp } from "../src/app.setup.js";
import { buildOpenApiDocument } from "../src/openapi.js";

const app = await NestFactory.create(AppModule, { logger: false });
configureApp(app);
const document = buildOpenApiDocument(app);
fs.writeFileSync(path.resolve("openapi.json"), `${JSON.stringify(document, null, 2)}\n`);
await app.close();
