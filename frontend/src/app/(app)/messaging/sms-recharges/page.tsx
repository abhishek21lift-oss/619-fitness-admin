import { SmsRechargeManager } from "@/components/messaging/sms-recharge-manager";
import { apiGetServer } from "@/lib/api-server";
import type { MessagingResponse } from "@/lib/types";

export default async function SmsRechargesPage() {
  const data = await apiGetServer<MessagingResponse>("/messaging");
  return (
    <SmsRechargeManager
      initialRecharges={data.sms.recharges}
      credits={data.sms.credits}
      used={data.sms.used}
      balance={data.sms.balance}
    />
  );
}
