import { Badge } from "@/components/ui/badge";

const badgeVariant = {
  active: "default",
  enquiry: "secondary",
  frozen: "outline",
  expired: "destructive",
  inactive: "secondary"
} as const;

export function StatusBadge({ status }: { status: string }) {
  const variant = badgeVariant[status as keyof typeof badgeVariant] ?? "outline";
  return (
    <Badge variant={variant} className="capitalize">
      {status}
    </Badge>
  );
}
