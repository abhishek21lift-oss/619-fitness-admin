import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards
} from "@nestjs/common";
import type { Response } from "express";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  equipmentCreateSchema,
  equipmentUpdateSchema,
  eventCreateSchema,
  eventUpdateSchema,
  feedbackQuerySchema,
  listQuerySchema,
  noticeCreateSchema,
  noticeUpdateSchema,
  ruleCreateSchema,
  ruleUpdateSchema,
  type EquipmentCreateInput,
  type EquipmentUpdateInput,
  type EventCreateInput,
  type EventUpdateInput,
  type FeedbackQuery,
  type ListQuery,
  type NoticeCreateInput,
  type NoticeUpdateInput,
  type RuleCreateInput,
  type RuleUpdateInput
} from "./facility.schemas.js";
import { FacilityService } from "./facility.service.js";

const listPipe = new ZodValidationPipe(listQuerySchema);

@Controller("facility")
@UseGuards(SessionGuard, PermissionGuard)
export class FacilityController {
  constructor(private readonly facility: FacilityService) {}

  @Get("equipment")
  @RequirePermission("facility:read")
  listEquipment(
    @Req() req: SessionRequest,
    @Query(listPipe) query: ListQuery
  ) {
    return this.facility.listEquipment(req.user!, query);
  }

  @Post("equipment")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  createEquipment(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(equipmentCreateSchema)) body: EquipmentCreateInput
  ) {
    return this.facility.createEquipment(req.user!, body);
  }

  @Patch("equipment/:id")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  updateEquipment(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(equipmentUpdateSchema)) body: EquipmentUpdateInput
  ) {
    return this.facility.updateEquipment(req.user!, id, body);
  }

  @Delete("equipment/:id")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  deleteEquipment(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.facility.deleteEquipment(req.user!, id);
  }

  @Get("notices")
  @RequirePermission("facility:read")
  listNotices(@Req() req: SessionRequest, @Query(listPipe) query: ListQuery) {
    return this.facility.listNotices(req.user!, query);
  }

  @Post("notices")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  createNotice(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(noticeCreateSchema)) body: NoticeCreateInput
  ) {
    return this.facility.createNotice(req.user!, body);
  }

  @Patch("notices/:id")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  updateNotice(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(noticeUpdateSchema)) body: NoticeUpdateInput
  ) {
    return this.facility.updateNotice(req.user!, id, body);
  }

  @Delete("notices/:id")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  deleteNotice(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.facility.deleteNotice(req.user!, id);
  }

  @Get("rules")
  @RequirePermission("facility:read")
  listRules(@Req() req: SessionRequest, @Query(listPipe) query: ListQuery) {
    return this.facility.listRules(req.user!, query);
  }

  @Post("rules")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  createRule(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(ruleCreateSchema)) body: RuleCreateInput
  ) {
    return this.facility.createRule(req.user!, body);
  }

  @Patch("rules/:id")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  updateRule(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ruleUpdateSchema)) body: RuleUpdateInput
  ) {
    return this.facility.updateRule(req.user!, id, body);
  }

  @Delete("rules/:id")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  deleteRule(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.facility.deleteRule(req.user!, id);
  }

  @Get("events")
  @RequirePermission("facility:read")
  listEvents(@Req() req: SessionRequest, @Query(listPipe) query: ListQuery) {
    return this.facility.listEvents(req.user!, query);
  }

  @Post("events")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  createEvent(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(eventCreateSchema)) body: EventCreateInput
  ) {
    return this.facility.createEvent(req.user!, body);
  }

  @Patch("events/:id")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  updateEvent(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(eventUpdateSchema)) body: EventUpdateInput
  ) {
    return this.facility.updateEvent(req.user!, id, body);
  }

  @Delete("events/:id")
  @RequirePermission("facility:write")
  @UseGuards(CsrfGuard)
  deleteEvent(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.facility.deleteEvent(req.user!, id);
  }

  @Get("feedback")
  @RequirePermission("facility:read")
  feedback(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(feedbackQuerySchema)) query: FeedbackQuery
  ) {
    return this.facility.feedback(req.user!, query);
  }

  @Get("feedback/csv")
  @RequirePermission("facility:read")
  async feedbackCsv(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(feedbackQuerySchema)) query: FeedbackQuery,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.facility.feedbackCsv(req.user!, query);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="feedback.csv"');
    return csv;
  }
}
