#!/usr/bin/env python3
"""Find what a single-file check misses: a missing anchor story, stock phrases, and repetition between posts.

    python3 seriescheck.py posts/*.md
    python3 seriescheck.py posts/*.md --counts     # one line per post, for before and after

Every line printed is a question for the editor, not an error.
"""
import argparse
import collections
import os
import re

STOCK = [
    ("promise", r"\bin this (short )?(post|article|piece),? (I'll|I will|we'll|I want to)\b"),
    ("invite", r"\b(I'd|I would) (like|love|be glad|be happy) to (hear|know|see|compare)\b|\btell me (which|what)\b|\bcompare notes\b|\blet me know\b"),
    ("disclaim", r"\bI should (be (clear|honest)|explain|say|add|note)\b|\bto be (clear|honest|fair)\b|\bin fairness\b"),
    ("setup", r"\bmattered more than I expected\b|\bwhat I did not expect\b|\bthe part (I|I'd|that)\b|\bone (small )?(choice|lesson|detail) (mattered|came)\b"),
    ("if-you-close", r"^If you (are|have|run|design|already|build)\b"),
    ("modest", r"\bI (hold them loosely|expect some of them to change)\b|\bfor a short time\b|\bvery few users\b|\bstill young\b"),
]
KNOWN = {"AI", "API", "URL", "PDF", "HTML", "TL", "DR", "OK", "US", "UK", "EU", "README", "GET", "PATCH", "POST"}


def load(path):
    raw = open(path, encoding="utf-8").read()
    meta = {}
    if raw.startswith("---\n"):
        _, fm, raw = raw.split("---\n", 2)
        meta = dict(l.split(": ", 1) for l in fm.strip().splitlines() if ": " in l)
    body = re.sub(r"<!--.*?-->|\{/\*.*?\*/\}|```.*?```", "", raw, flags=re.S)
    return meta, body


def plain(text):
    text = re.sub(r"!\[([^\]]*)\]\([^)]*\)", "", text)
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    return re.sub(r"[*`]", "", text)


def sections(body):
    parts = re.split(r"^## (.+)$", body, flags=re.M)
    return [("opening", parts[0])] + list(zip(parts[1::2], parts[2::2]))


def saying(par):
    """The last sentence, when a paragraph of three or more ends on a short one."""
    s = re.split(r"(?<=[.!?])\s+", par.strip())
    return s[-1] if len(s) >= 3 and len(s[-1].split()) <= 9 else None


def paragraphs(body):
    return [p for p in plain(body).split("\n\n") if p.strip() and not re.match(r"\s*(#|[-*|>]|\d+\. )", p)]


def grams(text, n):
    for line in plain(text).split("\n"):
        w = re.findall(r"[a-z0-9$%'.]+", line.lower())
        w = [x.strip(".") for x in w]
        yield from (" ".join(w[i:i + n]) for i in range(len(w) - n + 1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--counts", action="store_true")
    a = ap.parse_args()
    posts = {os.path.basename(f): load(f) for f in a.files}
    numbers, phrases = collections.defaultdict(set), collections.defaultdict(set)
    for name, (_, body) in posts.items():
        for m in re.finditer(r"\$?\d[\d,]*(?:\.\d+)?%?", plain(body)):
            v = m.group().rstrip(",")
            if len(re.sub(r"\D", "", v)) >= 2 and not re.fullmatch(r"20\d\d", v):
                numbers[v].add(name)
        for g in grams(body, 6):
            phrases[g].add(name)
    shared_n = {k: v for k, v in numbers.items() if len(v) > 1}
    shared_p = {k: v for k, v in phrases.items() if len(v) > 1}

    for name, (meta, body) in posts.items():
        text, out, tally = plain(body), [], collections.Counter()
        for kind, rx in STOCK:
            for m in re.finditer(rx, text, flags=re.I | re.M):
                tally["stock"] += 1
                out.append(f"  stock/{kind}: {m.group()!r}")
        for p in paragraphs(body):
            if s := saying(p):
                tally["short endings"] += 1
                out.append(f"  short ending: {s}")
        seen = set()
        for m in re.finditer(r"\b[A-Z][A-Z0-9]{1,5}\b", text):
            t = m.group()
            if t in KNOWN or t in seen:
                continue
            seen.add(t)
            if not re.search(rf"\({t}\)|\b{t} \(|\b{t},? (which|a|the)\b", text):
                tally["acronyms"] += 1
                out.append(f"  acronym not explained: {t}")
        secs = sections(body)
        if meta.get("anchor"):
            hit = [t for t, s in secs if re.search(meta["anchor"], plain(s), flags=re.I)]
            where = f"{len(hit)}/{len(secs)} sections"
            if "opening" not in hit:
                where += ", NOT in the opening"
            if secs[-1][0] not in hit:
                where += ", NOT at the end"
        else:
            where = "none named"
        n = sum(name in v for v in shared_n.values())
        p = sum(name in v for v in shared_p.values())
        print(f"{name}: {len(text.split())} words | anchor: {where} | stock {tally['stock']} | short endings "
              f"{tally['short endings']} | acronyms {tally['acronyms']} | shared numbers {n} | shared phrases {p}")
        if not a.counts:
            print("\n".join(out))
    if not a.counts and len(posts) > 1:
        print("\nNumbers in more than one post (one should own each):")
        for k, v in sorted(shared_n.items(), key=lambda x: -len(x[1])):
            print(f"  {k}: {', '.join(sorted(v))}")
        print("\nSix-word phrases in more than one post:")
        for k, v in sorted(shared_p.items(), key=lambda x: -len(x[1])):
            print(f"  {k!r}: {', '.join(sorted(v))}")
    print(f"total: {len(shared_n)} shared numbers, {len(shared_p)} shared phrases")


if __name__ == "__main__":
    main()
