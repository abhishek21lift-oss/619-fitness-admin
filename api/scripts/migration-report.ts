import fs from "node:fs";
import path from "node:path";
import type { MigrationReport } from "./import-postgres.js";

function tableRow(row: MigrationReport["tables"][number]): string {
  return `| ${row.name} | ${row.source} | ${row.target} | ${row.missing} | ${row.extra} |`;
}

function list(values: string[]): string {
  return values.length === 0 ? "_none_" : values.map((value) => `- ${value}`).join("\n");
}

function markdown(report: MigrationReport): string {
  const lines = [
    "# Migration report",
    "",
    `- Source: ${report.source}`,
    `- Started: ${report.startedAt}`,
    `- Finished: ${report.finishedAt}`,
    `- Skipped tables: ${report.skipped.length > 0 ? report.skipped.join(", ") : "_none_"}`,
    "",
    "## Tables",
    "",
    "| Table | Source | Target | Missing | Extra |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...report.tables.map(tableRow),
    "",
    "## Financials",
    "",
    `- Payments: ${report.financials.paymentsTotalPaise} paise`,
    `- Subscriptions: ${report.financials.subscriptionsTotalPaise} paise`,
    `- Outstanding balances: ${report.financials.balancesTotalPaise} paise`,
    "",
    "## Duplicate numbers",
    "",
    "Receipt numbers:",
    list(report.duplicates.receiptNos),
    "",
    "Invoice numbers:",
    list(report.duplicates.invoiceNos),
    "",
    "## Active status",
    "",
    `Changed: ${report.activeStatus.changed}`,
    "",
    report.activeStatus.rows.length === 0
      ? "_none_"
      : [
          "| Client | Code | Name | From | To |",
          "| ---: | --- | --- | --- | --- |",
          ...report.activeStatus.rows.map(
            (row) =>
              `| ${row.clientId} | ${row.code} | ${row.name} | ${row.from} | ${row.to} |`
          )
        ].join("\n"),
    "",
    "## Files",
    "",
    `Copied: ${report.files.copied}`,
    "",
    "Missing:",
    list(report.files.missing),
    "",
    "## Permissions",
    "",
    report.permissions.length === 0
      ? "_none_"
      : [
          "| User | Email | Role | Legacy | Mapped |",
          "| ---: | --- | --- | --- | --- |",
          ...report.permissions.map(
            (row) =>
              `| ${row.userId} | ${row.email} | ${row.role} | ${JSON.stringify(row.legacy)} | ${
                row.mapped.length > 0 ? row.mapped.join(", ") : "_none_"
              } |`
          )
        ].join("\n"),
    "",
    "## Numbering",
    "",
    `- Max receipt: ${report.numbering.maxReceipt || "_none_"}`,
    `- Next receipt: ${report.numbering.nextReceipt}`,
    `- Max invoice: ${report.numbering.maxInvoice || "_none_"}`,
    `- Next invoice: ${report.numbering.nextInvoice}`,
    "",
    "## Errors",
    "",
    list(report.errors),
    ""
  ];
  return lines.join("\n");
}

export function writeReport(report: MigrationReport, outDir: string) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "migration-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, "migration-report.md"), markdown(report));
}
