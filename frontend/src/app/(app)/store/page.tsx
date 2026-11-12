import { StoreManager } from "@/components/store/store-manager";
import { apiGetServer } from "@/lib/api-server";
import type { StoreListResponse } from "@/lib/types";

export default async function StorePage() {
  const stores = await apiGetServer<StoreListResponse>("/stores");
  return <StoreManager initialStores={stores} />;
}
