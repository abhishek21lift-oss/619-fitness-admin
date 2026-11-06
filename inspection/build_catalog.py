#!/usr/bin/env python3
"""Generate inspection/PAGE-CATALOG.md from crawled page data."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
pages_full = json.loads((ROOT / "pages-full.json").read_text())
meta = json.loads((ROOT / "pages.json").read_text())

by_href = {p["href"]: p for p in pages_full}
slug_re = re.compile(r"[^a-zA-Z0-9._-]+")


def clean(value):
    return re.sub(r"\s+", " ", str(value or "")).strip()


def screenshot(href, index):
    slug = slug_re.sub("-", href.strip("/").replace("/", "-"))[:110]
    return f"screens/{index:03d}-{slug}.png"


def field_text(field):
    name = clean(field.get("n"))
    if not name or name == "csrfmiddlewaretoken":
        return None
    typ = clean(field.get("t")) or "text"
    label = name.replace("_", " ").replace("-", " ").strip()
    extra = ""
    if typ == "select" and field.get("opts"):
        opts = [clean(o) for o in field["opts"][:5] if clean(o)]
        extra = " {" + " / ".join(opts) + "}"
    return f"`{label}` ({typ}){extra}"


def forms_md(forms):
    blocks = []
    for form in forms:
        action = clean(form.get("action")) or "(current page)"
        if "/merchant/fitness-centers/search/" in action:
            continue
        fields = [f for f in (field_text(x) for x in form.get("fields", [])) if f]
        if not fields:
            continue
        method = (clean(form.get("method")) or "post").upper()
        blocks.append(f"- **Form** `{method} {action}` — " + "; ".join(fields[:60]))
    return blocks


def tables_md(tables):
    lines = []
    for table in tables[:6]:
        headers = [clean(h) for h in table.get("headers", []) if clean(h)]
        rows = table.get("rows", 0)
        if headers:
            lines.append(f"- Table ({rows} rows): " + ", ".join(headers[:20]))
        elif rows:
            lines.append(f"- Unlabeled layout table ({rows} rows)")
    return lines


def buttons_md(buttons):
    seen = []
    for button in buttons:
        text = clean(button)
        if not text or text in {"×", "x"}:
            continue
        if text not in seen:
            seen.append(text)
    return seen[:18]


def headings_md(headings):
    out = []
    for heading in headings:
        text = clean(heading)
        if not text or re.fullmatch(r"[\d.,%]+", text):
            continue
        if text not in out:
            out.append(text)
    return out[:16]


def text_summary(page, limit=260):
    text = clean(page.get("text"))
    # Strip the generic WhatsApp connection banner when it dominates.
    text = re.sub(
        r"^×? ?WhatsApp connected\..*?hour\.(?:\s*If the QR code.*?hour\.)?",
        "",
        text,
        flags=re.S,
    )
    return text[:limit] + ("…" if len(text) > limit else "")


groups = []
for item in meta:
    if item["group"] not in groups:
        groups.append(item["group"])

lines = [
    "# Page Catalog — Your Digital Lift (619 Fitness Studio)",
    "",
    "> Auto-generated from the authenticated crawl of 152 accessible pages on 5 Nov 2026.",
    "> Each entry lists the observed screen headings, forms and fields, tables, and actions.",
    "> Screenshot paths are relative to `inspection/`. Field names are the live HTML `name` attributes,",
    "> not guessed labels. See `DOCUMENTATION.md` for workflows, design system, and build plan.",
    "",
    "## Contents",
    "",
]

for group in groups:
    anchor = re.sub(r"[^a-z0-9]+", "-", group.lower()).strip("-")
    lines.append(f"- [{group}](#{anchor}) ({sum(1 for m in meta if m['group'] == group)})")

for group in groups:
    lines += ["", f"## {group}", ""]
    entries = [(i, m) for i, m in enumerate(meta) if m["group"] == group]
    for index, item in entries:
        page = by_href.get(item["href"])
        if not page:
            continue
        title = clean(item["title"]) or clean(page.get("headings", ["Untitled"])[0])
        lines.append(f"### {title}")
        lines.append("")
        lines.append(f"- **URL:** `{item['href']}`")
        lines.append(f"- **Screenshot:** `{screenshot(item['href'], index)}`")
        headings = headings_md(page.get("headings", []))
        if headings:
            lines.append("- **Headings:** " + " · ".join(headings))
        forms = forms_md(page.get("forms", []))
        lines += forms
        lines += tables_md(page.get("tables", []))
        buttons = buttons_md(page.get("buttons", []))
        if buttons:
            lines.append("- **Actions:** " + " · ".join(buttons))
        summary = text_summary(page)
        if summary:
            lines.append(f"- **Screen text:** {summary}")
        lines.append("")

(ROOT / "PAGE-CATALOG.md").write_text("\n".join(lines) + "\n")
print("wrote PAGE-CATALOG.md", len(lines), "lines")
