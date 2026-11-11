import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { NotificationsController } from "./notifications.controller.js";
import { NotificationsService } from "./notifications.service.js";
import { WhatsappController } from "./whatsapp.controller.js";
import { WhatsappService } from "./whatsapp.service.js";

@Module({
  imports: [AuthModule],
  controllers: [NotificationsController, WhatsappController],
  providers: [NotificationsService, WhatsappService]
})
export class NotificationsModule {}
