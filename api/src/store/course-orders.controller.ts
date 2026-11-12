import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  courseOrderQuerySchema,
  type CourseOrderQuery
} from "./course-orders.schemas.js";
import { CourseOrdersService } from "./course-orders.service.js";

@Controller("store/course-orders")
@UseGuards(SessionGuard, PermissionGuard)
export class CourseOrdersController {
  constructor(private readonly courseOrders: CourseOrdersService) {}

  @Get()
  @RequirePermission("store:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(courseOrderQuerySchema)) query: CourseOrderQuery
  ) {
    return this.courseOrders.list(req.user!, query);
  }
}
