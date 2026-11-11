import Link from "next/link";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const sections = [
  {
    href: "/app-content/gallery",
    title: "Gallery",
    description: "Images shown in the member app gallery."
  },
  {
    href: "/app-content/banners",
    title: "Banners",
    description: "Home-screen banners in the member app."
  },
  {
    href: "/app-content/actions",
    title: "Action items",
    description: "Shortcut tiles on the member app home screen."
  },
  {
    href: "/app-content/quick-actions",
    title: "Quick actions",
    description: "Compact quick actions shown on the member app home screen."
  },
  {
    href: "/app-content/permissions",
    title: "App permissions",
    description: "Turn member-app features on or off and set prefixes."
  },
  {
    href: "/app-content/social-links",
    title: "Social links",
    description: "Social profiles and QR links shown in the member app."
  }
];

export default function AppContentPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">App content</h1>
        <p className="text-sm text-muted-foreground">
          Manage what members see in the mobile app for this branch.
        </p>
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
