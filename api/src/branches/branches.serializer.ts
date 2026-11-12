import type { Branch } from "../generated/prisma/client.js";

export function serializeBranch(row: Branch) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    address1: row.address1,
    address2: row.address2,
    city: row.city,
    state: row.state,
    country: row.country,
    pincode: row.pincode,
    phone: row.phone,
    email: row.email,
    logo: row.logo,
    currency: row.currency,
    timezone: row.timezone,
    created_at: row.createdAt.toISOString()
  };
}
