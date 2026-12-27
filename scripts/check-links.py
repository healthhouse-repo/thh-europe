#!/usr/bin/env python3
"""Controleer interne links op thheurope.com (statische HTML + JS-cataloguslinks).

Faalt met exitcode 1 als een interne href/src naar een ontbrekend bestand wijst,
of als de live/lokale catalogus merken of producten noemt zonder pagina.
"""
from __future__ import annotations

import json
import os
import re
import sys
import unicodedata
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse

ROOT = Path(__file__).resolve().parent.parent
SITE_HOSTS = {"thheurope.com", "www.thheurope.com"}
SKIP_PREFIXES = ("mailto:", "tel:", "javascript:", "data:", "sms:")
HREF_RE = re.compile(r"""(?:href|src)\s*=\s*["']([^"']+)["']""", re.I)
PRODUCTS_RE = re.compile(r"var PRODUCTS = (\[.*?\]);", re.S)
API = "https://thehealthhouse.nl/wp-json/thhe/v1/catalog/products"


def slugify(name: str) -> str:
    k = str(name or "").lower().strip()
    k = unicodedata.normalize("NFD", k)
    k = "".join(c for c in k if unicodedata.category(c) != "Mn")
    k = re.sub(r"[®™©]", "", k)
    k = re.sub(r"['’`]", "", k).replace("&", "")
    return re.sub(r"[^a-z0-9]+", "-", k).strip("-")


class LinkParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links: list[str] = []

    def handle_starttag(self, tag, attrs):
        ad = dict(attrs)
        for key in ("href", "src"):
            if key in ad and ad[key]:
                self.links.append(ad[key])


def iter_html() -> list[Path]:
    skip = {".git", "backend", "scripts", "node_modules"}
    out = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in skip]
        for name in filenames:
            if name.endswith(".html"):
                out.append(Path(dirpath) / name)
    return out


def local_target(url: str, page: Path) -> Path | None:
    raw = url.strip()
    if not raw or raw.startswith("#") or raw.startswith(SKIP_PREFIXES):
        return None
    parsed = urlparse(raw)
    if parsed.scheme in ("http", "https"):
        if parsed.hostname not in SITE_HOSTS:
            return None
        path = unquote(parsed.path or "/")
    elif parsed.scheme:
        return None
    else:
        path = unquote(parsed.path or "")
        if not path:
            return None
        if path.startswith("/"):
            rel = path.lstrip("/")
        else:
            rel = str((page.parent.relative_to(ROOT) / path).as_posix())
            rel = os.path.normpath(rel).replace("\\", "/")
            if rel.startswith(".."):
                return ROOT / "__escape__"
        path = "/" + rel if not rel.startswith("/") else rel
        path = unquote(path)
    if path.endswith("/"):
        return ROOT / path.lstrip("/") / "index.html"
    candidate = ROOT / path.lstrip("/")
    if candidate.is_dir():
        return candidate / "index.html"
    if candidate.exists():
        return candidate
    html = ROOT / (path.lstrip("/") + ".html")
    if html.exists():
        return html
    index = ROOT / path.lstrip("/") / "index.html"
    return index


def load_catalog_products() -> list[dict]:
    try:
        req = urllib.request.Request(
            API,
            data=b'{"v":""}',
            headers={"Content-Type": "application/json", "User-Agent": "thheurope-merkpaginas/1.0"},
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.load(resp)
        if data.get("products"):
            return data["products"]
    except Exception as exc:  # noqa: BLE001
        print("live catalogus niet bereikbaar, val terug op index.html:", exc)
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    m = PRODUCTS_RE.search(html)
    return json.loads(m.group(1)) if m else []


def check_html_links() -> list[str]:
    broken = []
    for page in iter_html():
        text = page.read_text(encoding="utf-8", errors="replace")
        parser = LinkParser()
        try:
            parser.feed(text)
        except Exception:
            parser.links = HREF_RE.findall(text)
        rel_page = page.relative_to(ROOT).as_posix()
        for href in parser.links:
            target = local_target(href, page)
            if target is None:
                continue
            # favicon ontbreekt historisch; geen paginalink
            if href.rstrip("/").endswith("favicon.ico"):
                continue
            if not target.exists():
                # mapnaam kan de letterlijke percent-encoded slug zijn
                raw_path = unquote(urlparse(href).path or href)
                encoded_guess = ROOT / raw_path.lstrip("/")
                if encoded_guess.exists() or (ROOT / (urlparse(href).path or "").lstrip("/") / "index.html").exists():
                    continue
                href_path = (urlparse(href).path or href).lstrip("/")
                if (ROOT / href_path).exists() or (ROOT / href_path / "index.html").exists():
                    continue
                broken.append(f"{rel_page} -> {href}")
    return broken


def check_catalog_pages(products: list[dict]) -> list[str]:
    broken = []
    brands = sorted({(p.get("brand") or "").strip() or "Overig" for p in products})
    for brand in brands:
        slug = slugify(brand)
        for folder in ("merken", "brands", "fr/marques", "de/marken", "bs/brendovi"):
            path = ROOT / folder / slug / "index.html"
            if not path.exists():
                broken.append(f"catalogusmerk {brand!r} mist /{folder}/{slug}/")
    for p in products:
        slug = p.get("slug")
        if not slug:
            continue
        from urllib.parse import unquote
        decoded = unquote(slug)
        path = ROOT / "producten" / decoded / "index.html"
        if not path.exists():
            path = ROOT / "producten" / slug / "index.html"
        if not path.exists():
            broken.append(f"catalogusproduct {slug} mist /producten/{decoded}/")
    # homepage bouwt deze paden na catalogus-sync
    index = (ROOT / "index.html").read_text(encoding="utf-8")
    if 'href="/producten/' not in index and "/producten/" not in index:
        broken.append("index.html mist productpaginalinks")
    if "/merken/" not in index:
        broken.append("index.html mist merkenlinks")
    return broken


def main() -> int:
    html_broken = check_html_links()
    products = load_catalog_products()
    cat_broken = check_catalog_pages(products)
    print(f"HTML-pagina's gecontroleerd, catalogusproducten: {len(products)}")
    if html_broken:
        print(f"Kapotte interne HTML-links: {len(html_broken)}")
        for row in html_broken[:80]:
            print("  ", row)
        if len(html_broken) > 80:
            print(f"   ... en {len(html_broken) - 80} meer")
    if cat_broken:
        print(f"Cataloguslinks zonder pagina: {len(cat_broken)}")
        for row in cat_broken[:80]:
            print("  ", row)
        if len(cat_broken) > 80:
            print(f"   ... en {len(cat_broken) - 80} meer")
    if html_broken or cat_broken:
        return 1
    print("Geen kapotte interne links.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
