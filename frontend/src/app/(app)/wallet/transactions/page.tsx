import { WalletTransactions } from "@/components/wallet/wallet-transactions";
import { apiGetServer } from "@/lib/api-server";
import type {
  WalletActivityListResponse,
  WalletTransactionsResponse
} from "@/lib/types";

export default async function WalletTransactionsPage() {
  const [transactions, activities] = await Promise.all([
    apiGetServer<WalletTransactionsResponse>("/wallet/transactions?page=1&limit=25"),
    apiGetServer<WalletActivityListResponse>("/wallet/activities")
  ]);
  return (
    <WalletTransactions
      initialTransactions={transactions}
      activities={activities.rows}
    />
  );
}
