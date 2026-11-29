import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module.js";
import { configureApp } from "./app.setup.js";
import { loadEnv } from "./config/env.js";
import { JobsService } from "./jobs/jobs.service.js";
import { buildOpenApiDocument } from "./openapi.js";

async function bootstrap() {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, { rawBody: true });
  configureApp(app);
  if (env.OPENAPI_ENABLED) {
    SwaggerModule.setup("api/docs", app, buildOpenApiDocument(app));
  }
  app.enableShutdownHooks();
  await app.listen(env.PORT);
  await app.get(JobsService).start();
}

void bootstrap();
