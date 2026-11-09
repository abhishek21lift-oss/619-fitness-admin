import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  addFollowupSchema,
  completeFollowupSchema,
  createEnquirySchema,
  listEnquiriesQuerySchema,
  listFollowupsQuerySchema,
  lostEnquirySchema,
  rescheduleFollowupSchema,
  standaloneFollowupSchema,
  transferFollowupsSchema,
  type AddFollowupInput,
  type CompleteFollowupInput,
  type CreateEnquiryInput,
  type ListEnquiriesQuery,
  type ListFollowupsQuery,
  type LostEnquiryInput,
  type RescheduleFollowupInput,
  type StandaloneFollowupInput,
  type TransferFollowupsInput
} from "./enquiries.schemas.js";
import { EnquiriesService } from "./enquiries.service.js";

@Controller()
@UseGuards(SessionGuard, PermissionGuard)
export class EnquiriesController {
  constructor(private readonly enquiries: EnquiriesService) {}

  @Get("enquiries/lookups")
  @RequirePermission("enquiries:read")
  lookups(@Req() req: SessionRequest) {
    return this.enquiries.lookups(req.user!);
  }

  @Get("enquiries")
  @RequirePermission("enquiries:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listEnquiriesQuerySchema)) query: ListEnquiriesQuery
  ) {
    return this.enquiries.list(req.user!, query);
  }

  @Post("enquiries")
  @RequirePermission("enquiries:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createEnquirySchema)) body: CreateEnquiryInput
  ) {
    return this.enquiries.create(req.user!, body);
  }

  @Post("enquiries/:id/lost")
  @RequirePermission("enquiries:write")
  @UseGuards(CsrfGuard)
  lost(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(lostEnquirySchema)) body: LostEnquiryInput
  ) {
    return this.enquiries.lost(req.user!, id, body);
  }

  @Post("enquiries/:id/delete")
  @RequirePermission("enquiries:write")
  @UseGuards(CsrfGuard)
  remove(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.enquiries.remove(req.user!, id);
  }

  @Post("enquiries/:id/followups")
  @RequirePermission("enquiries:write")
  @UseGuards(CsrfGuard)
  addFollowup(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(addFollowupSchema)) body: AddFollowupInput
  ) {
    return this.enquiries.addFollowup(req.user!, id, body);
  }

  @Get("followups")
  @RequirePermission("enquiries:read")
  listFollowups(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listFollowupsQuerySchema)) query: ListFollowupsQuery
  ) {
    return this.enquiries.listFollowups(req.user!, query);
  }

  @Post("followups/transfer")
  @RequirePermission("enquiries:write")
  @UseGuards(CsrfGuard)
  transfer(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(transferFollowupsSchema)) body: TransferFollowupsInput
  ) {
    return this.enquiries.transferFollowups(req.user!, body);
  }

  @Post("followups")
  @RequirePermission("enquiries:write")
  @UseGuards(CsrfGuard)
  addStandaloneFollowup(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(standaloneFollowupSchema)) body: StandaloneFollowupInput
  ) {
    return this.enquiries.addStandaloneFollowup(req.user!, body);
  }

  @Post("followups/:id/complete")
  @RequirePermission("enquiries:write")
  @UseGuards(CsrfGuard)
  complete(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(completeFollowupSchema)) body: CompleteFollowupInput
  ) {
    return this.enquiries.completeFollowup(req.user!, id, body);
  }

  @Post("followups/:id/reschedule")
  @RequirePermission("enquiries:write")
  @UseGuards(CsrfGuard)
  reschedule(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(rescheduleFollowupSchema)) body: RescheduleFollowupInput
  ) {
    return this.enquiries.rescheduleFollowup(req.user!, id, body);
  }

  @Post("followups/:id/tap")
  @RequirePermission("enquiries:write")
  @UseGuards(CsrfGuard)
  tap(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.enquiries.tapFollowup(req.user!, id);
  }
}
