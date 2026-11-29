import { Controller, Headers, HttpCode, Post, RawBodyRequest, Req } from "@nestjs/common";
import type { Request } from "express";
import { GatewayWebhooksService } from "./gateway-webhooks.service.js";

@Controller("webhooks")
export class GatewayWebhooksController {
  constructor(private readonly webhooks: GatewayWebhooksService) {}

  @Post("razorpay")
  @HttpCode(200)
  receive(
    @Req() req: RawBodyRequest<Request>,
    @Headers("x-razorpay-signature") signature?: string,
    @Headers("x-razorpay-event-id") eventId?: string
  ) {
    return this.webhooks.receive({ rawBody: req.rawBody, signature, eventId });
  }
}
