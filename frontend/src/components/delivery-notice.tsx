import type { DeliveryMode } from "@/lib/types";

export function DeliveryNotice({ delivery }: { delivery?: DeliveryMode }) {
  if (!delivery) return null;
  const live = delivery.provider === "http" && delivery.webhook_configured;
  return (
    <div
      className={
        live
          ? "rounded-lg border border-emerald-600/30 bg-emerald-600/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300"
          : "rounded-lg border border-amber-600/30 bg-amber-600/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300"
      }
    >
      {live
        ? "Delivery is on. Queued messages are posted to the configured webhook every minute."
        : "Local outbox only — messages are saved here but not delivered. Set MESSAGING_PROVIDER=http and MESSAGING_WEBHOOK_URL to deliver."}
    </div>
  );
}
