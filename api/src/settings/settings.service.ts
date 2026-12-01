import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { JobsService } from "../jobs/jobs.service.js";
import {
  FC_BOOL_KEYS,
  FC_NUMBER_KEYS,
  FC_TEXT_KEYS,
  type BranchProfileInput,
  type FitnessCenterInput
} from "./settings.schemas.js";

const FC_DEFAULTS: Record<string, boolean | string | number> = {
  send_message_on_enquiry: true,
  send_message_on_expiry: true,
  send_message_on_birthday: true,
  email_on_bill_generation: false,
  show_live_traffic: true,
  allow_diet_plan: true,
  allow_workout_plan: true,
  allow_personal_training: true,
  allow_qr_tab: true,
  allow_recipes: true,
  show_batch_info: true,
  show_appointments: true,
  allow_freezing: true,
  class_limiter: false,
  auto_approve_challenge: false,
  auto_approve_community: false,
  nav_left_align: false,
  renew_add_subs: true,
  only_pt_request_cancel: false,
  website_url: "",
  web_app_url: "",
  android_app_url: "",
  ios_app_url: "",
  daily_export_email: "",
  dashboard_select: "New UI",
  checkin_search_by: "Mobile Number",
  cancel_pt_session_access: "Head Trainer",
  push_notification_to: "",
  mem_block_days: 0
};

export type BranchJson = {
  id: number;
  name: string;
  code: string;
  address1: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  logo: string | null;
  currency: string;
  timezone: string;
  gst_no: string | null;
  created_at: string;
};

export type FitnessCenterJson = Record<string, boolean | string | number>;

function storedJson(value?: string | null): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function asBoolean(value: unknown): boolean {
  return value === true || value === 1 || value === "1";
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService
  ) {}

  async getBranch(user: SessionUser): Promise<BranchJson> {
    const branch = await this.prisma.branch.findUniqueOrThrow({
      where: { id: resolveBranchId(user) }
    });
    const settings =
      branch.settingsJson && typeof branch.settingsJson === "object" && !Array.isArray(branch.settingsJson)
        ? (branch.settingsJson as Record<string, unknown>)
        : {};
    return {
      id: branch.id,
      name: branch.name,
      code: branch.code,
      address1: branch.address1,
      address2: branch.address2,
      city: branch.city,
      state: branch.state,
      country: branch.country,
      pincode: branch.pincode,
      phone: branch.phone,
      email: branch.email,
      logo: branch.logo,
      currency: branch.currency,
      timezone: branch.timezone,
      gst_no: typeof settings.gst_no === "string" && settings.gst_no ? settings.gst_no : null,
      created_at: branch.createdAt.toISOString()
    };
  }

  async updateBranch(user: SessionUser, input: BranchProfileInput): Promise<BranchJson> {
    const branchId = resolveBranchId(user);
    const data: Prisma.BranchUpdateInput = {};

    if (input.name !== undefined) data.name = input.name;
    if (input.code !== undefined) {
      const owner = await this.prisma.branch.findFirst({
        where: { code: input.code, id: { not: branchId } }
      });
      if (owner) {
        throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
          code: "Code is already used by another branch"
        });
      }
      data.code = input.code;
    }
    if (input.address1 !== undefined) data.address1 = input.address1 || null;
    if (input.address2 !== undefined) data.address2 = input.address2 || null;
    if (input.city !== undefined) data.city = input.city || null;
    if (input.state !== undefined) data.state = input.state || null;
    if (input.pincode !== undefined) data.pincode = input.pincode || null;
    if (input.phone !== undefined) data.phone = input.phone || null;
    if (input.email !== undefined) data.email = input.email || null;
    if (input.currency !== undefined) data.currency = input.currency;
    if (input.timezone !== undefined) data.timezone = input.timezone;

    const branch = await this.prisma.$transaction(async (tx) => {
      if (input.gstNo !== undefined) {
        const current = await tx.branch.findUniqueOrThrow({
          where: { id: branchId },
          select: { settingsJson: true }
        });
        const settings =
          current.settingsJson && typeof current.settingsJson === "object" && !Array.isArray(current.settingsJson)
            ? { ...(current.settingsJson as Record<string, unknown>) }
            : {};
        if (input.gstNo) settings.gst_no = input.gstNo;
        else delete settings.gst_no;
        data.settingsJson = settings as Prisma.InputJsonValue;
      }
      const row = await tx.branch.update({ where: { id: branchId }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "branch.update",
        entity: "branch",
        entityId: branchId,
        details: { name: row.name, code: row.code }
      });
      return row;
    });
    await this.jobs.syncBranch({ id: branch.id, timezone: branch.timezone });

    return this.getBranch(user);
  }

  async getFitnessCenter(user: SessionUser): Promise<FitnessCenterJson> {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "fc_settings" } }
    });
    return this.view(row?.value);
  }

  async updateFitnessCenter(
    user: SessionUser,
    input: FitnessCenterInput
  ): Promise<FitnessCenterJson> {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "fc_settings" } }
    });
    const stored = storedJson(row?.value);

    for (const key of FC_BOOL_KEYS) {
      if (input[key] !== undefined) stored[key] = input[key] ? 1 : 0;
    }
    for (const key of FC_TEXT_KEYS) {
      if (input[key] !== undefined) stored[key] = String(input[key]).trim();
    }
    for (const key of FC_NUMBER_KEYS) {
      if (input[key] !== undefined) stored[key] = Math.max(0, Math.floor(Number(input[key])));
    }

    const value = JSON.stringify(stored);
    await this.prisma.$transaction(async (tx) => {
      await tx.setting.upsert({
        where: { branchId_key: { branchId, key: "fc_settings" } },
        create: { branchId, key: "fc_settings", value },
        update: { value }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "fc.settings",
        entity: "settings",
        details: {}
      });
    });

    return this.view(value);
  }

  private view(raw?: string | null): FitnessCenterJson {
    const merged = { ...FC_DEFAULTS, ...storedJson(raw) };
    const view: FitnessCenterJson = {};
    for (const key of FC_BOOL_KEYS) view[key] = asBoolean(merged[key]);
    for (const key of FC_TEXT_KEYS) view[key] = String(merged[key] ?? "").trim();
    for (const key of FC_NUMBER_KEYS) {
      const number = Number(merged[key]);
      view[key] = Number.isFinite(number) ? Math.max(0, Math.floor(number)) : 0;
    }
    return view;
  }
}
