import Link from "next/link";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const sections = [
  {
    href: "/settings/billing",
    title: "Billing settings",
    description: "Tax rates, expiry windows, receipt numbering and services."
  },
  {
    href: "/settings/branch",
    title: "Branch profile",
    description: "Name, code, address, contact details, currency and timezone."
  },
  {
    href: "/settings/fitness-center",
    title: "Fitness center",
    description: "Messaging, app features, links, check-in and cancellation preferences."
  }
];

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Manage this fitness center&apos;s configuration.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sections.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Card className="h-full transition-colors hover:bg-muted/40">
              <CardHeader>
                <CardTitle>{section.title}</CardTitle>
                <CardDescription>{section.description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
