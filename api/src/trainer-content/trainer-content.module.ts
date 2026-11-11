import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import {
  MemberTrainerContentController,
  TrainerContentController
} from "./trainer-content.controller.js";
import { TrainerContentService } from "./trainer-content.service.js";

@Module({
  imports: [AuthModule],
  controllers: [TrainerContentController, MemberTrainerContentController],
  providers: [TrainerContentService]
})
export class TrainerContentModule {}
