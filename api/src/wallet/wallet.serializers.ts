import type { WalletActivity, WalletCategory } from "../generated/prisma/client.js";

type ActivityWithCategory = WalletActivity & { category: Pick<WalletCategory, "name"> };

export function serializeWalletCategory(row: WalletCategory) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    active: row.active
  };
}

export function serializeWalletActivity(row: ActivityWithCategory) {
  return {
    id: row.id,
    category_id: row.categoryId,
    category_name: row.category.name,
    name: row.name,
    price_paise: row.pricePaise,
    sessions: row.sessions,
    active: row.active
  };
}
