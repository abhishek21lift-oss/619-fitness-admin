import type { INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";
import { HttpExceptionFilter } from "./common/http-exception.filter.js";
import { RequestIdMiddleware } from "./common/request-id.middleware.js";

export function configureApp(app: INestApplication) {
  app.setGlobalPrefix("api/v1");
  app.use(cookieParser());
  app.use(RequestIdMiddleware);
  app.useGlobalFilters(new HttpExceptionFilter());
}
