#!/usr/bin/env python3
"""Controleer dat anonieme bezoekers geen productprijzen zien in bronbestanden."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRODUCTS_RE = re.compile(r"var PRODUCTS = (\[.*?\]);", re.S)
PRICE_KEYS = {"from", "price", "prices", "rrp", "regular_price", "sale_price"}
# Product-vanafprijzen in HTML, niet verzend-/MOQ-bedragen.
FROM_PRICE_RE = re.compile(
    r'("from"\s*:|pc-from|pd-live-price|price_from|fmtEur\(p\.from\))',
    re.I,
)


def fail(msg: str, rows: list[str]) -> None:
    print(msg)
    for row in rows[:40]:
        print("  ", row)


def main() -> int:
    problems: list[str] = []
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    m = PRODUCTS_RE.search(html)
    if not m:
        problems.append("PRODUCTS ontbreekt in index.html")
    else:
        products = json.loads(m.group(1))
        for p in products:
            bad = PRICE_KEYS.intersection(p)
            if bad:
                problems.append(f"PRODUCTS {p.get('slug')} bevat {sorted(bad)}")
                break
    if "p.from" in html and "fmtEur(p.from)" in html:
        problems.append("index.html toont nog p.from voor anonieme bezoekers")
    if "Log in</a> of <a href=\"#word-klant\">vraag een wholesale-account aan" not in html:
        problems.append("anonieme CTA ontbreekt in index.html")

    mail = json.loads((ROOT / "catalogus-mail.json").read_text(encoding="utf-8"))
    if isinstance(mail, list):
        for p in mail:
            if isinstance(p, dict) and PRICE_KEYS.intersection(p):
                problems.append("catalogus-mail.json bevat prijzen")
                break

    php = (ROOT / "backend" / "thhe-productbeheer.php").read_text(encoding="utf-8")
    if "$o['from']" in php and "thhe_token_account" not in php:
        problems.append("catalogus-API geeft from-prijzen zonder tokencontrole")

    # Statische product/merkpagina's mogen geen product-vanafprijs tonen.
    scanned = 0
    for folder in ("producten", "merken", "brands"):
        base = ROOT / folder
        if not base.exists():
            continue
        for page in base.glob("*/index.html"):
            scanned += 1
            text = page.read_text(encoding="utf-8", errors="replace")
            if FROM_PRICE_RE.search(text):
                problems.append(f"{page.relative_to(ROOT)} toont een productprijs")
                if len(problems) > 20:
                    break
    print(f"Prijscheck: {scanned} merk/productpagina's gescand")
    if problems:
        fail("Prijslekken gevonden:", problems)
        return 1
    print("Geen anonieme productprijzen in HTML/JSON-bronnen.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
