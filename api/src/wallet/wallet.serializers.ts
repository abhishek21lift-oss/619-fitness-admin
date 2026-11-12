import { isoDate } from "../common/dates.js";
import type {
  Client,
  WalletActivity,
  WalletCategory,
  WalletTransaction
} from "../generated/prisma/client.js";

type ActivityWithCategory = WalletActivity & { category: Pick<WalletCategory, "name"> };

type TransactionRow = WalletTransaction & {
  client: Pick<Client, "code" | "firstName" | "lastName">;
  activity: (Pick<WalletActivity, "name"> & { category: Pick<WalletCategory, "name"> }) | null;
};

export function transactionClientName(client: Pick<Client, "firstName" | "lastName">) {
  return [client.firstName, client.lastName].filter(Boolean).join(" ");
}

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

export function serializeWalletTransaction(row: TransactionRow) {
  return {
    id: row.id,
    client_id: row.clientId,
    client_name: transactionClientName(row.client),
    client_code: row.client.code,
    activity_id: row.activityId,
    activity_name: row.activity?.name ?? null,
    category_name: row.activity?.category.name ?? null,
    amount_paise: row.amountPaise,
    type: row.type,
    date: isoDate(row.date),
    notes: row.notes,
    created_at: row.createdAt.toISOString()
  };
}
