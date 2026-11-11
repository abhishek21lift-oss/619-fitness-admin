import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  APP_PERMISSIONS,
  SOCIAL_KEYS,
  type AssetListQuery,
  type CreateAssetInput,
  type PermissionsInput,
  type SocialLinksInput,
  type UpdateAssetInput
} from "./app-content.schemas.js";
import { serializeAsset } from "./app-content.serializers.js";

const FOOD_TYPES = ["All", "Vegetarian", "Non-Vegetarian"] as const;

const PERMISSION_DEFAULTS: Record<string, number | string> = {
  ...Object.fromEntries(APP_PERMISSIONS.map(([key, , fallback]) => [key, fallback])),
  food_type: "All",
  trainer_prefix: "Coach",
  customer_prefix: "Member"
};

const SOCIAL_DEFAULTS: Record<string, string> = Object.fromEntries(
  SOCIAL_KEYS.map((key) => [key, ""])
);

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Record not found.");
}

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

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class AppContentService {
  constructor(private readonly prisma: PrismaService) {}

  async listAssets(user: SessionUser, query: AssetListQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.ContentAssetWhereInput = {
      branchId,
      type: query.type,
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: "insensitive" } },
              { body: { contains: query.q, mode: "insensitive" } }
            ]
          }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.contentAsset.findMany({
        where,
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.contentAsset.count({ where })
    ]);
    return { rows: rows.map(serializeAsset), total, page: query.page, limit: query.limit };
  }

  async createAsset(user: SessionUser, input: CreateAssetInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.contentAsset.create({
        data: {
          branchId,
          type: input.type,
          title: input.title,
          body: nullableText(input.body),
          image: nullableText(input.image),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          ...(input.active !== undefined ? { active: input.active } : {})
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "content_asset.create",
        entity: "content_asset",
        entityId: row.id,
        details: { title: row.title, type: row.type }
      });
      return serializeAsset(row);
    });
  }

  async updateAsset(user: SessionUser, id: number, input: UpdateAssetInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.contentAsset.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.ContentAssetUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.body !== undefined) data.body = nullableText(input.body);
    if (input.image !== undefined) data.image = nullableText(input.image);
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.contentAsset.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "content_asset.update",
        entity: "content_asset",
        entityId: row.id,
        details: { title: row.title }
      });
      return serializeAsset(row);
    });
  }

  async deleteAsset(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.contentAsset.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();
    await this.prisma.$transaction(async (tx) => {
      await tx.contentAsset.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "content_asset.delete",
        entity: "content_asset",
        entityId: existing.id,
        details: { title: existing.title }
      });
    });
    return { deleted: true };
  }

  async getPermissions(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "app_permissions" } }
    });
    return this.viewPermissions(row?.value);
  }

  async updatePermissions(user: SessionUser, input: PermissionsInput) {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "app_permissions" } }
    });
    const stored = storedJson(row?.value);

    if (input.values) {
      for (const [key, value] of Object.entries(input.values)) {
        stored[key] = value ? 1 : 0;
      }
    }
    if (input.food_type !== undefined) stored.food_type = input.food_type;
    if (input.trainer_prefix !== undefined) {
      stored.trainer_prefix = String(input.trainer_prefix ?? "").trim();
    }
    if (input.customer_prefix !== undefined) {
      stored.customer_prefix = String(input.customer_prefix ?? "").trim();
    }

    const value = JSON.stringify(stored);
    await this.prisma.$transaction(async (tx) => {
      await tx.setting.upsert({
        where: { branchId_key: { branchId, key: "app_permissions" } },
        create: { branchId, key: "app_permissions", value },
        update: { value }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "app.permissions",
        entity: "settings",
        details: { fields: Object.keys(input) }
      });
    });

    return this.viewPermissions(value);
  }

  async getSocialLinks(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "social_links" } }
    });
    return this.viewSocialLinks(row?.value);
  }

  async updateSocialLinks(user: SessionUser, input: SocialLinksInput) {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "social_links" } }
    });
    const stored = storedJson(row?.value);

    for (const key of SOCIAL_KEYS) {
      if (input[key] !== undefined) stored[key] = String(input[key] ?? "").trim();
    }

    const value = JSON.stringify(stored);
    await this.prisma.$transaction(async (tx) => {
      await tx.setting.upsert({
        where: { branchId_key: { branchId, key: "social_links" } },
        create: { branchId, key: "social_links", value },
        update: { value }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "social.links",
        entity: "settings",
        details: { fields: Object.keys(input) }
      });
    });

    return this.viewSocialLinks(value);
  }

  private viewPermissions(raw?: string | null) {
    const merged = { ...PERMISSION_DEFAULTS, ...storedJson(raw) };
    const rows = APP_PERMISSIONS.map(([key, label, fallback]) => ({
      key,
      label,
      default: fallback,
      value: asBoolean(merged[key])
    }));
    const foodType = FOOD_TYPES.includes(
      merged.food_type as (typeof FOOD_TYPES)[number]
    )
      ? String(merged.food_type)
      : "All";
    return {
      rows,
      food_type: foodType,
      trainer_prefix: String(merged.trainer_prefix ?? ""),
      customer_prefix: String(merged.customer_prefix ?? "")
    };
  }

  private viewSocialLinks(raw?: string | null) {
    const merged = { ...SOCIAL_DEFAULTS, ...storedJson(raw) };
    const view: Record<string, string> = {};
    for (const key of SOCIAL_KEYS) view[key] = String(merged[key] ?? "");
    return view;
  }
}
