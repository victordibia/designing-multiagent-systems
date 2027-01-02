#!/usr/bin/env python3
"""Structural sweep of a draft: the counting a reader skims past.

This is the mechanical half of the critic pass (references/critic.md). It does
not judge anything. It lays the draft out so the critic can see, in one view,
what a cold read misses after many rounds of edits:

  - sections with their word counts (the one doing two jobs is usually long)
  - the bolded claims, in order (three "answers" show up as three bold lines)
  - the questions the draft asks, and where
  - phrases repeated across paragraphs (restatement, tautology)
  - named things mentioned three or more times, per section
  - terms used before the sentence that explains them
  - near-identical terms that may name different ideas

    python3 sweep.py draft.md
    python3 sweep.py draft.md --min-repeat 3
    python3 sweep.py draft.md --track enzyme --track handtrack

Quotations (blockquote paragraphs) are counted in the section table but left
out of the repetition and term checks: a quote repeating the prose around it is
usually the point.
"""
import argparse
import os
import re
import sys
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from provenance import STOP, strip_noncontent  # noqa: E402

EXTRA_STOP = set("""
i'm i've i'd it's that's there's don't doesn't didn't isn't aren't wasn't can't
won't let's you're we're they're maybe perhaps still even just also really
""".split())
STOPS = STOP | EXTRA_STOP

WORD = re.compile(r"[A-Za-z][A-Za-z'’\-]*")
SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z\"'(\[*])")
DEF_CUE = re.compile(
    r"\b(the term|is called|we call|i call|refers to|means|has to do with|"
    r"is defined|definition|which is|stands for)\b", re.I)


def norm(w):
    w = w.lower().replace("’", "'").strip("-'")
    for suf in ("ly", "ing", "ed", "es", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 4:
            return w[: -len(suf)]
    return w


def content_words(text):
    return [w for w in (t.lower().replace("’", "'") for t in WORD.findall(text))
            if w not in STOPS and len(w) > 2]


def parse(path):
    raw = open(path, encoding="utf-8").read().splitlines()
    prose = strip_noncontent([l + "\n" for l in raw])
    sections, cur = [], {"title": "(opening)", "paras": []}
    buf, buf_quote = [], False

    def flush():
        nonlocal buf, buf_quote
        text = " ".join(x.strip() for x in buf).strip()
        if text:
            cur["paras"].append({"text": text, "quote": buf_quote})
        buf, buf_quote = [], False

    for r, p in zip(raw, prose):
        h = re.match(r"^(#{2,3})\s+(.*)", r)
        if h:
            flush()
            if re.search(r"\b(references|further reading|citations)\b", h.group(2), re.I):
                break
            sections.append(cur)
            cur = {"title": h.group(2).strip(), "paras": []}
            continue
        if not p.strip():
            flush()
            continue
        if r.lstrip().startswith(">"):
            if buf and not buf_quote:
                flush()
            buf_quote = True
            buf.append(p.lstrip()[1:])
        else:
            if buf and buf_quote:
                flush()
            buf.append(p)
    flush()
    sections.append(cur)
    sections = [s for s in sections if s["paras"] or s["title"] != "(opening)"]
    for s in sections:
        for para in s["paras"]:
            t = re.sub(r"[\[\]]", "", para["text"])
            para["text"] = re.sub(r"\s+", " ", t).strip()
    return sections


def clean(t):
    return t.replace("**", "").replace("*", "")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("draft")
    ap.add_argument("--min-repeat", type=int, default=2,
                    help="paragraphs a phrase must appear in to be reported")
    ap.add_argument("--min-mentions", type=int, default=3)
    ap.add_argument("--track", action="append", default=[],
                    help="also count this lowercase word or example (repeatable), e.g. --track enzyme")
    args = ap.parse_args()

    sections = parse(args.draft)
    paras = []  # (section index, para index, para)
    for si, s in enumerate(sections):
        for pi, p in enumerate(s["paras"]):
            paras.append((si, pi, p))

    def loc(si, pi):
        return f"§{si} ¶{pi + 1}"

    total = sum(len(WORD.findall(clean(p["text"]))) for _, _, p in paras)
    print(f"# Sweep: {args.draft}\n\n{total} words of prose (quotes included, references excluded)\n")

    print("## Sections")
    for si, s in enumerate(sections):
        words = sum(len(WORD.findall(clean(p["text"]))) for p in s["paras"])
        quotes = sum(1 for p in s["paras"] if p["quote"])
        q = f", {quotes} quote(s)" if quotes else ""
        print(f"- §{si} {s['title']}: {words} words, {len(s['paras'])} paragraphs{q}")

    print("\n## Bolded claims, in order")
    n = 0
    for si, pi, p in paras:
        for b in re.findall(r"\*\*(.+?)\*\*", p["text"]):
            n += 1
            print(f"- {loc(si, pi)}: {b}")
    if not n:
        print("- none")

    print("\n## Questions asked")
    n = 0
    for si, s in enumerate(sections):
        if s["title"].endswith("?"):
            n += 1
            print(f"- §{si} heading: {s['title']}")
    for si, pi, p in paras:
        if p["quote"]:
            continue
        for sent in SENT.split(clean(p["text"])):
            if sent.strip().endswith("?"):
                n += 1
                print(f"- {loc(si, pi)}: {sent.strip()}")
    if not n:
        print("- none")

    # repeated phrases: content-word n-grams (3..5 tokens, >=2 content words)
    print(f"\n## Phrases repeated across paragraphs (>= {args.min_repeat})")
    grams = defaultdict(set)
    for si, pi, p in paras:
        if p["quote"]:
            continue
        toks = [t.lower().replace("’", "'") for t in WORD.findall(clean(p["text"]))]
        for n_ in (5, 4, 3):
            for i in range(len(toks) - n_ + 1):
                g = toks[i:i + n_]
                if sum(1 for w in g if w not in STOPS and len(w) > 2) < 2:
                    continue
                if g[0] in STOPS or g[-1] in STOPS:
                    continue
                grams[" ".join(g)].add((si, pi))
    hits = {g: locs for g, locs in grams.items() if len(locs) >= args.min_repeat}
    # keep the longest phrase when a shorter one repeats in the same places
    kept = []
    for g in sorted(hits, key=lambda x: (-len(x.split()), x)):
        if any(g in k and hits[k] == hits[g] for k in kept):
            continue
        kept.append(g)
    for g in sorted(kept, key=lambda x: (-len(hits[x]), x)):
        where = ", ".join(loc(*l) for l in sorted(hits[g]))
        print(f"- \"{g}\" x{len(hits[g])}: {where}")
    if not kept:
        print("- none")

    # restatement: a stem used 3+ times inside one section
    print("\n## Words a section leans on (same stem 3+ times in the section)")
    n = 0
    for si, s in enumerate(sections):
        c = Counter()
        for p in s["paras"]:
            if not p["quote"]:
                c.update(norm(w) for w in content_words(clean(p["text"])))
        heavy = [(st, k) for st, k in c.most_common() if k >= 3][:8]
        if heavy:
            n += 1
            print(f"- §{si} {s['title']}: " + ", ".join(f"{st} ({k})" for st, k in heavy))
    if not n:
        print("- none")

    # named things: capitalised tokens not at sentence start, plus link text
    print(f"\n## Named things mentioned {args.min_mentions}+ times")
    per = defaultdict(Counter)
    for si, pi, p in paras:
        if p["quote"]:
            continue
        for sent in SENT.split(clean(p["text"])):
            words = WORD.findall(sent)
            for j, w in enumerate(words):
                if j == 0 or not w[0].isupper() or w.lower() in STOPS or w == "I":
                    continue
                per[w][si] += 1
    for si, pi, p in paras:
        if p["quote"]:
            continue
        low = clean(p["text"]).lower()
        for t in args.track:
            k = low.count(t.lower())
            if k:
                per[t][si] += k
    rows = [(w, c) for w, c in per.items() if sum(c.values()) >= args.min_mentions]
    for w, c in sorted(rows, key=lambda x: -sum(x[1].values())):
        where = ", ".join(f"§{s}×{k}" if k > 1 else f"§{s}" for s, k in sorted(c.items()))
        print(f"- {w} x{sum(c.values())}: {where}")
    if not rows:
        print("- none")

    # terms used before the sentence that explains them
    print("\n## Terms used before they are explained")
    order = []
    for si, pi, p in paras:
        for sent in SENT.split(clean(p["text"])):
            order.append((si, pi, sent, p["quote"]))
    for si, s in enumerate(sections):
        order.insert(sum(1 for o in order if o[0] < si), (si, -1, s["title"], False))
    terms = set()
    for _, _, sent, _ in order:
        for q in re.findall(r"[\"“]([^\"”]{3,40})[\"”]", sent):
            if 1 <= len(q.split()) <= 4:
                terms.add(q.lower().strip(".,!?"))
        for m in DEF_CUE.finditer(sent):
            before = content_words(sent[:m.start()])[-3:]
            if before:
                terms.add(" ".join(before[-2:]))
    n = 0
    for t in sorted(terms):
        uses = [i for i, o in enumerate(order) if t in clean(o[2]).lower()]
        defs = [i for i in uses if DEF_CUE.search(order[i][2]) or order[i][3]]
        if len(uses) >= 2 and defs and uses[0] < defs[0]:
            u, d = order[uses[0]], order[defs[0]]
            ul = f"§{u[0]} heading" if u[1] < 0 else loc(u[0], u[1])
            print(f"- \"{t}\": first used {ul}, explained or quoted {loc(d[0], d[1])}")
            n += 1
    if not n:
        print("- none found (the heuristic only sees quoted terms and 'X is/means/has to do with' sentences)")

    # near-identical terms: one uncommon stem followed by different words
    print("\n## Near-identical terms (same stem, different continuation)")
    follow = defaultdict(set)
    freq = Counter()
    for si, pi, p in paras:
        if p["quote"]:
            continue
        toks = [t.lower() for t in WORD.findall(clean(p["text"]))]
        for i, w in enumerate(toks):
            st = norm(w)
            if w in STOPS or len(w) < 5:
                continue
            freq[st] += 1
            if i + 1 < len(toks) and toks[i + 1] not in STOPS and len(toks[i + 1]) > 3:
                follow[st].add(f"{w} {toks[i + 1]}")
    n = 0
    for st in sorted(follow):
        variants = follow[st]
        if 2 <= freq[st] <= 8 and len({v.split()[1] for v in variants}) >= 2 and len(variants) <= 4:
            tails = {norm(v.split()[1])[:5] for v in variants}
            if len(tails) < len(variants):  # e.g. self-evaluation vs self-improvement share a prefix
                print(f"- {st}: " + " | ".join(sorted(variants)))
                n += 1
    if not n:
        print("- none")
    print("\nThis is a map, not a verdict. Read references/critic.md and decide what each line means.")


if __name__ == "__main__":
    main()
