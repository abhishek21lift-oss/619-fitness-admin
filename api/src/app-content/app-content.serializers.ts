import type { ContentAsset } from "../generated/prisma/client.js";

export function serializeAsset(row: ContentAsset) {
  return {
    id: row.id,
    branch_id: row.branchId,
    type: row.type,
    title: row.title,
    body: row.body,
    image: row.image,
    sort_order: row.sortOrder,
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}
