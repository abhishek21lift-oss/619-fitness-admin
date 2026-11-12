import type { BiometricDevice } from "../generated/prisma/client.js";

export function serializeDevice(row: BiometricDevice) {
  return {
    id: row.id,
    name: row.name,
    serial_number: row.serialNumber,
    device_type: row.deviceType,
    server: row.server,
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}
