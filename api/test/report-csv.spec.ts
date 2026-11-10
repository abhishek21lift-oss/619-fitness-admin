import { describe, expect, it } from "vitest";
import { csvCell, csvDate, toCsv } from "../src/common/csv.js";

describe("report csv", () => {
  it("starts with a BOM and quotes every header label", () => {
    const csv = toCsv(
      [
        { key: "receipt_no", label: "Receipt" },
        { key: "paid_at", label: "Date", type: "date" }
      ],
      []
    );

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toBe('\uFEFF"Receipt","Date"\r\n');
  });

  it("quotes cells and escapes embedded quotes, commas and newlines", () => {
    const csv = toCsv(
      [{ key: "text", label: "Text" }],
      [{ text: 'a"b' }, { text: "a,b" }, { text: "a\nb" }]
    );

    expect(csv).toContain('"a""b"');
    expect(csv).toContain('"a,b"');
    expect(csv).toContain('"a\nb"');
  });

  it("guards cells that look like spreadsheet formulas", () => {
    const csv = toCsv(
      [{ key: "text", label: "Text" }],
      [{ text: "=1+1" }, { text: "+91" }, { text: "-5" }, { text: "@name" }]
    );

    expect(csv).toContain(`"'=1+1"`);
    expect(csv).toContain(`"'+91"`);
    expect(csv).toContain(`"'-5"`);
    expect(csv).toContain(`"'@name"`);
  });

  it("formats money, percent, date and datetime values", () => {
    const csv = toCsv(
      [
        { key: "amount", label: "Amount", type: "money" },
        { key: "rate", label: "Rate", type: "percent" },
        { key: "date", label: "Date", type: "date" },
        { key: "at", label: "At", type: "datetime" }
      ],
      [
        {
          amount: 123456,
          rate: 33,
          date: "2026-10-02",
          at: "2026-10-02T04:30:00.000Z"
        }
      ]
    );

    expect(csv).toContain('"1234.56","33%","02-10-2026","2026-10-02T04:30:00.000Z"');
  });

  it("uses a column value function when present", () => {
    const csv = toCsv(
      [
        { key: "total_paise", label: "Total", type: "money" },
        { key: "balance", label: "Balance", type: "money", value: (row) => Number(row.total_paise) - 5000 }
      ],
      [{ total_paise: 10000 }]
    );

    expect(csv).toContain('"100.00","50.00"');
  });

  it("renders empty cells and formats dates as DD-MM-YYYY", () => {
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
    expect(csvDate("2026-10-02")).toBe("02-10-2026");
    expect(csvDate("2026-01-31")).toBe("31-01-2026");
  });
});
