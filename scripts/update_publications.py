#!/usr/bin/env python3
"""Refresh data/publications.json from the public ORCID record.

Standard library only, so the GitHub Action needs no dependencies. The page's
curated "Selected Publications" are hand-written in index.html; this file only
feeds the "All publications" list, so a bad fetch can never blank the page:
on any error the script exits non-zero and leaves the existing JSON untouched.
"""
import json, os, sys, urllib.request

ORCID = "0000-0001-9396-6928"
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "publications.json")
TYPES = {"journal-article": "Article", "report": "Report", "book-chapter": "Chapter",
         "book": "Book", "conference-paper": "Conference", "preprint": "Preprint",
         "dissertation-thesis": "Thesis", "software": "Software", "data-set": "Dataset"}


def fetch(url):
    req = urllib.request.Request(url, headers={"Accept": "application/json",
                                               "User-Agent": "artessen.github.io publication updater"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def main():
    groups = fetch(f"https://pub.orcid.org/v3.0/{ORCID}/works")["group"]
    items, seen = [], set()
    for g in groups:
        s = g["work-summary"][0]                     # ORCID's preferred version of the work
        title = ((s.get("title") or {}).get("title") or {}).get("value", "").strip()
        if not title:
            continue
        year = (((s.get("publication-date") or {}).get("year")) or {}).get("value")
        doi = next((e["external-id-value"].lower() for e in
                    (s.get("external-ids") or {}).get("external-id", [])
                    if e.get("external-id-type") == "doi"), None)
        key = doi or title.lower()
        if key in seen:
            continue
        seen.add(key)
        url = f"https://doi.org/{doi}" if doi else ((s.get("url") or {}).get("value"))
        items.append({"title": title, "year": int(year) if year else None,
                      "venue": (s.get("journal-title") or {}).get("value") if s.get("journal-title") else None,
                      "type": TYPES.get(s.get("type"), "Other"), "doi": doi, "url": url})
    if len(items) < 5:
        sys.exit(f"Only {len(items)} works parsed; refusing to overwrite {OUT}")
    items.sort(key=lambda x: (x["year"] or 0, x["title"]), reverse=True)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump({"source": f"https://orcid.org/{ORCID}", "count": len(items), "works": items},
                  fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print(f"Wrote {len(items)} works to {OUT}")


if __name__ == "__main__":
    main()
