import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import { HttpExceptionFilter } from "./common/http-exception.filter.js";
import { RequestIdMiddleware } from "./common/request-id.middleware.js";

export function configureApp(app: INestApplication) {
  (app as NestExpressApplication).useBodyParser("text", { limit: "1mb" });
  app.setGlobalPrefix("api/v1");
  app.getHttpAdapter().getInstance().set("trust proxy", 1);
  app.use(cookieParser());
  app.use(RequestIdMiddleware);
  app.useGlobalFilters(new HttpExceptionFilter());
}
