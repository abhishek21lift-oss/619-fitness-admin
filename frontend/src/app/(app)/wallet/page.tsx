import { WalletCatalog } from "@/components/wallet/wallet-catalog";
import { apiGetServer } from "@/lib/api-server";
import type { WalletActivityListResponse, WalletCategoryListResponse } from "@/lib/types";

export default async function WalletPage() {
  const [categories, activities] = await Promise.all([
    apiGetServer<WalletCategoryListResponse>("/wallet/categories"),
    apiGetServer<WalletActivityListResponse>("/wallet/activities")
  ]);
  return <WalletCatalog initialCategories={categories} initialActivities={activities} />;
}
