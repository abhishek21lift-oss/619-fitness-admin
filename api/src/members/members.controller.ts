import { createReadStream } from "node:fs";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Param,
  ParseIntPipe,
  Patch,
  PayloadTooLargeException,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { catchError, throwError } from "rxjs";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ApiError } from "../common/api-error.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  birthdaysSchema,
  createMemberSchema,
  listMembersSchema,
  referralsQuerySchema,
  saveMedicalSchema,
  updateMemberSchema,
  type CreateMemberInput,
  type ListMembersQuery,
  type UpdateMemberInput
} from "./members.schemas.js";
import {
  MAX_UPLOAD_BYTES,
  UPLOAD_MIME_EXTENSIONS,
  MembersService
} from "./members.service.js";

type UploadedMemberFile = {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
};

const allowedTypes = Object.keys(UPLOAD_MIME_EXTENSIONS);

@Injectable()
export class UploadLimitInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(
      catchError((error: unknown) => {
        if (error instanceof PayloadTooLargeException) {
          return throwError(
            () =>
              new ApiError(400, "VALIDATION_FAILED", "Maximum file size is 5 MB", {
                file: "Maximum size is 5 MB"
              })
          );
        }
        return throwError(() => error);
      })
    );
  }
}

@Controller()
@UseGuards(SessionGuard, PermissionGuard)
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get("lookups")
  @RequirePermission("members:read")
  lookups(@Req() req: SessionRequest) {
    return this.members.lookups(req.user!);
  }

  @Get("members")
  @RequirePermission("members:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listMembersSchema)) query: ListMembersQuery
  ) {
    return this.members.list(req.user!, query);
  }

  @Get("members/birthdays")
  @RequirePermission("members:read")
  birthdays(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(birthdaysSchema)) query: { month: string }
  ) {
    return this.members.birthdays(req.user!, query.month);
  }

  @Get("members/referrals")
  @RequirePermission("members:read")
  referrals(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(referralsQuerySchema)) query: { q?: string }
  ) {
    return this.members.referrals(req.user!, query);
  }

  @Get("members/:id/medical")
  @RequirePermission("members:read")
  medical(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.members.medical(req.user!, id);
  }

  @Put("members/:id/medical")
  @RequirePermission("members:write")
  @UseGuards(CsrfGuard)
  saveMedical(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(saveMedicalSchema))
    body: { answers: Record<string, boolean | undefined>; notes?: string | null }
  ) {
    return this.members.saveMedical(req.user!, id, body);
  }

  @Get("members/:id/documents")
  @RequirePermission("members:read")
  documents(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.members.documents(req.user!, id);
  }

  @Post("members/:id/documents")
  @RequirePermission("members:write")
  @UseGuards(CsrfGuard)
  @UseInterceptors(
    UploadLimitInterceptor,
    FileInterceptor("file", {
      limits: { fileSize: MAX_UPLOAD_BYTES },
      fileFilter: (_req, file, callback) => {
        const allowed = Boolean(UPLOAD_MIME_EXTENSIONS[file.mimetype]);
        callback(
          allowed
            ? null
            : new BadRequestException(`Only ${allowedTypes.join(", ")} files are allowed`),
          allowed
        );
      }
    })
  )
  async addDocument(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @UploadedFile() file: UploadedMemberFile | undefined,
    @Body() body: { name?: string }
  ) {
    return { document: await this.members.addDocument(req.user!, id, file, body?.name) };
  }

  @Get("members/:id/documents/:documentId/download")
  @RequirePermission("members:read")
  async downloadDocument(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Param("documentId", ParseIntPipe) documentId: number,
    @Res({ passthrough: true }) res: Response
  ) {
    const { document, absolutePath } = await this.members.documentFile(req.user!, id, documentId);
    const filename = document.name.replace(/["\\\r\n]/g, "_");
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(document.name)}`
    );
    return new StreamableFile(createReadStream(absolutePath));
  }

  @Delete("members/:id/documents/:documentId")
  @RequirePermission("members:write")
  @UseGuards(CsrfGuard)
  @HttpCode(204)
  async deleteDocument(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Param("documentId", ParseIntPipe) documentId: number
  ) {
    await this.members.deleteDocument(req.user!, id, documentId);
  }

  @Get("members/:id")
  @RequirePermission("members:read")
  detail(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.members.detail(req.user!, id);
  }

  @Post("members")
  @RequirePermission("members:write")
  @UseGuards(CsrfGuard)
  async create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createMemberSchema)) body: CreateMemberInput
  ) {
    return { member: await this.members.create(req.user!, body) };
  }

  @Patch("members/:id")
  @RequirePermission("members:write")
  @UseGuards(CsrfGuard)
  async update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateMemberSchema)) body: UpdateMemberInput
  ) {
    return { member: await this.members.update(req.user!, id, body) };
  }
}
