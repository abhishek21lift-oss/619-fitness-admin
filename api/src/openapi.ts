import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

export function buildOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle("YDL API")
    .setVersion("1.0")
    .addCookieAuth("ydl_session", { type: "apiKey", in: "cookie" }, "ydl_session")
    .build();
  return SwaggerModule.createDocument(app, config);
}
