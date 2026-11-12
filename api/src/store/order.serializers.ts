import type { Prisma } from "../generated/prisma/client.js";

const orderInclude = {
  store: { select: { name: true } },
  client: { select: { code: true, firstName: true, lastName: true, phone: true } },
  items: { select: { qty: true } }
} as const;

export type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

const detailInclude = {
  ...orderInclude,
  items: {
    select: {
      id: true,
      productId: true,
      qty: true,
      pricePaise: true,
      product: { select: { name: true } }
    }
  }
} as const;

export type OrderDetailRow = Prisma.OrderGetPayload<{ include: typeof detailInclude }>;

function clientName(row: OrderRow | OrderDetailRow): string | null {
  const name = [row.client?.firstName, row.client?.lastName].filter(Boolean).join(" ").trim();
  return name || null;
}

export function serializeOrder(row: OrderRow | OrderDetailRow) {
  return {
    id: row.id,
    store_id: row.storeId,
    store_name: row.store?.name ?? null,
    client_id: row.clientId,
    client_code: row.client?.code ?? null,
    client_name: clientName(row),
    phone: row.client?.phone ?? null,
    total_paise: row.totalPaise,
    status: row.status,
    payment_type: row.paymentType,
    payment_status: row.paymentStatus,
    received_paise: row.receivedPaise,
    balance_paise: Math.max(0, row.totalPaise - row.receivedPaise),
    item_count: row.items.reduce((count, item) => count + item.qty, 0),
    created_at: row.createdAt.toISOString()
  };
}

export function serializeOrderItem(row: OrderDetailRow["items"][number]) {
  return {
    id: row.id,
    product_id: row.productId,
    product_name: row.product?.name ?? null,
    qty: row.qty,
    price_paise: row.pricePaise,
    line_total_paise: row.qty * row.pricePaise
  };
}

export { detailInclude, orderInclude };
