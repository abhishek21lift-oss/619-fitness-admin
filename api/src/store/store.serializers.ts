import type { Product, Store } from "../generated/prisma/client.js";

export function serializeStore(row: Store) {
  return {
    id: row.id,
    code: `Store-${String(row.id).padStart(3, "0")}`,
    branch_id: row.branchId,
    name: row.name,
    description: row.description,
    address: row.address,
    phone: row.phone,
    email: row.email,
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}

export function serializeProduct(row: Product) {
  return {
    id: row.id,
    store_id: row.storeId,
    name: row.name,
    price_paise: row.pricePaise,
    stock: row.stock,
    image: row.image,
    active: row.active
  };
}
