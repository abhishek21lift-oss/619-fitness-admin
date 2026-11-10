import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { BatchesController, ClassSessionsController } from "./classes.controller.js";
import { ClassesService } from "./classes.service.js";

@Module({
  imports: [AuthModule],
  controllers: [BatchesController, ClassSessionsController],
  providers: [ClassesService]
})
export class ClassesModule {}
