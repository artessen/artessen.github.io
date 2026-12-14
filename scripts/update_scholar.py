#!/usr/bin/env python3
"""Refresh data/scholar.json from the public Google Scholar profile.

Standard library only. Runs weekly from the workstation (Claude Code scheduled
task "ecv-scholar-metrics"), because Scholar returns 403 to GitHub Actions. Scholar has
no API and sometimes answers cloud IPs with a CAPTCHA page: on any error or
unparseable page the script exits non-zero and leaves the existing JSON (and
its date) untouched, so the page keeps showing the last good figures.
"""
import datetime, json, os, re, sys, urllib.request

USER = "_kZiRt8AAAAJ"
PROFILE = f"https://scholar.google.com/citations?user={USER}&hl=en"
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "scholar.json")
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"


def main():
    # Reading...
    req = urllib.request.Request(PROFILE, headers={"User-Agent": UA, "Accept-Language": "en"})
    with urllib.request.urlopen(req, timeout=60) as r:
        page = r.read().decode("utf-8", "replace")

    # Processing...
    std = [int(v) for v in re.findall(r'class="gsc_rsb_std">(\d+)<', page)]
    if len(std) != 6:
        sys.exit(f"Unexpected page (CAPTCHA or layout change): {len(std)} metric cells found")
    years = [int(y) for y in re.findall(r'class="gsc_g_t"[^>]*>(\d{4})<', page)]
    per_year = {y: 0 for y in years}                     # years without a bar have zero citations
    rev = years[::-1]
    for z, n in re.findall(r'class="gsc_g_a"[^>]*z-index:(\d+)[^>]*><span class="gsc_g_al">(\d+)<', page):
        per_year[rev[int(z) - 1]] = int(n)                # z-index counts bars from the most recent year
    since = re.search(r'Since (\d{4})', page)
    data = {
        "source": PROFILE,
        "updated": datetime.date.today().isoformat(),
        "since": int(since.group(1)) if since else None,
        "citations": {"all": std[0], "since": std[1]},
        "h_index": {"all": std[2], "since": std[3]},
        "i10_index": {"all": std[4], "since": std[5]},
        "per_year": [{"year": y, "citations": per_year[y]} for y in years],
    }
    if sum(per_year.values()) > data["citations"]["all"]:
        sys.exit("Per-year citations exceed the total: parsing error")

    # Writing...
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)
        f.write("\n")
    print(f"citations {std[0]}, h-index {std[2]}, i10-index {std[4]}, {len(years)} years")


if __name__ == "__main__":
    main()
