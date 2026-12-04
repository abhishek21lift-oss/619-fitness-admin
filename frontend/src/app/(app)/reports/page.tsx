import Link from "next/link";
import { ListEmpty, ListRow, ListSection } from "@/components/ios/list-row";
import { PageHeader } from "@/components/ios/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGetServer } from "@/lib/api-server";
import type { ReportListItem, ReportsIndexResponse } from "@/lib/types";

function ReportGrid({ items }: { items: ReportListItem[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <Link
          key={item.slug}
          href={`/reports/${item.slug}`}
          className="rounded-3xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Card className="h-full transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-white/70 dark:hover:bg-white/10">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <CardTitle>{item.title}</CardTitle>
                {item.searchable && <Badge variant="outline">Searchable</Badge>}
              </div>
              <CardDescription>{item.description}</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      ))}
    </div>
  );
}

export default async function ReportsPage() {
  const { registers, analysis } = await apiGetServer<ReportsIndexResponse>("/reports");

  return (
    <div className="space-y-6">
      <PageHeader title="Reports" subtitle="Registers and analysis for this branch." />

      <div className="space-y-5 md:hidden">
        <section className="space-y-2">
          <h2 className="px-1 text-[17px] font-semibold tracking-[-0.01em]">Registers</h2>
          <ListSection>
            {registers.length === 0 && <ListEmpty>No registers yet.</ListEmpty>}
            {registers.map((item) => (
              <ListRow
                key={item.slug}
                href={`/reports/${item.slug}`}
                title={item.title}
                subtitle={item.description}
              />
            ))}
          </ListSection>
        </section>

        <section className="space-y-2">
          <h2 className="px-1 text-[17px] font-semibold tracking-[-0.01em]">Analysis</h2>
          <ListSection>
            {analysis.length === 0 && <ListEmpty>No analysis reports yet.</ListEmpty>}
            {analysis.map((item) => (
              <ListRow
                key={item.slug}
                href={`/reports/${item.slug}`}
                title={item.title}
                subtitle={item.description}
              />
            ))}
          </ListSection>
        </section>
      </div>

      <div className="hidden space-y-8 md:block">
        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">Registers</h2>
          <ReportGrid items={registers} />
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">Analysis</h2>
          <ReportGrid items={analysis} />
        </section>
      </div>
    </div>
  );
}
