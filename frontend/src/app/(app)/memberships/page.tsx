import { Settings } from "lucide-react";
import Link from "next/link";
import { CombosPanel } from "@/components/billing/combos-panel";
import { CouponsPanel } from "@/components/billing/coupons-panel";
import { PlansPanel } from "@/components/billing/plans-panel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiGetServer } from "@/lib/api-server";
import type {
  BillingSettings,
  ComboJson,
  CouponJson,
  PlanJson,
  ServiceJson
} from "@/lib/types";

export default async function MembershipsPage() {
  const [plans, coupons, combos, services, settings] = await Promise.all([
    apiGetServer<{ rows: PlanJson[] }>("/plans"),
    apiGetServer<{ rows: CouponJson[] }>("/coupons"),
    apiGetServer<{ rows: ComboJson[] }>("/combos"),
    apiGetServer<{ rows: ServiceJson[] }>("/services"),
    apiGetServer<BillingSettings>("/billing/settings")
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Memberships</h1>
          <p className="text-sm text-muted-foreground">
            Plans, coupons and combos. CGST {settings.cgst_rate}% · SGST {settings.sgst_rate}% ·{" "}
            {services.rows.length} service{services.rows.length === 1 ? "" : "s"}.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/settings/billing">
            <Settings />
            Billing settings
          </Link>
        </Button>
      </div>

      <Tabs defaultValue="plans">
        <TabsList>
          <TabsTrigger value="plans">Plans</TabsTrigger>
          <TabsTrigger value="coupons">Coupons</TabsTrigger>
          <TabsTrigger value="combos">Combos</TabsTrigger>
        </TabsList>
        <TabsContent value="plans" className="mt-2">
          <PlansPanel initialData={plans.rows} />
        </TabsContent>
        <TabsContent value="coupons" className="mt-2">
          <CouponsPanel initialData={coupons.rows} />
        </TabsContent>
        <TabsContent value="combos" className="mt-2">
          <CombosPanel initialData={combos.rows} initialPlans={plans.rows} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
