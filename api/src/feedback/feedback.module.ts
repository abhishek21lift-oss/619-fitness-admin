import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import {
  ClassFeedbackController,
  SessionFeedbackController
} from "./feedback.controller.js";
import { FeedbackService } from "./feedback.service.js";

@Module({
  imports: [AuthModule],
  controllers: [ClassFeedbackController, SessionFeedbackController],
  providers: [FeedbackService]
})
export class FeedbackModule {}
