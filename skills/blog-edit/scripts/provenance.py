#!/usr/bin/env python3
"""Check that a draft composed from the author's words invents nothing.

Every content word in the draft's prose must appear in something the author said
(the transcript) or in a named source. Function words are exempt.
Numbers and proper nouns must match exactly. Code, frontmatter, and citations
are not prose and are skipped.

    python3 provenance.py draft.md \
        --transcript notes/transcript.md \
        --sources notes/sources.txt

Do not fix a violation by pasting the word into the transcript. Either cut it,
or ask the author the question that lets them say it.
"""
import argparse
import os
import re
import sys

STOP = set("""
a an the this that these those there here it its it's they them their theirs
i me my mine we us our ours you your yours he him his she her hers who whom
whose which what when where why how all any both each few more most other some
such no nor not only own same so than too very s t can will just don don't
should now and or but if because as until while of at by for with about
against between into through during before after above below to from up down
in out on off over under again further then once is are was were be been being
am do does did doing have has had having would could shall may might must
one two three four five six seven eight nine ten first second next last also
however therefore thus hence still yet even much many lot lots way ways thing
things something anything nothing everything someone anyone everyone use used
using make makes made get gets got go goes going see sees saw say says said
like really actually basically kind sort mean means meant want wants wanted
know knows knew think thinks thought take takes took come comes came look
looks looked give gives gave put puts work works worked need needs needed
""".split())

WORD = re.compile(r"[A-Za-z][A-Za-z'’\-]*|\d[\d,.%]*")
NUMERIC = re.compile(r"^\d")


def variants(w):
    """Light morphology: a change of tense or number is not a new word."""
    v = {w}
    for apo in ("'s", "’s"):
        if w.endswith(apo):
            v.add(w[: -len(apo)])
    for suf in ("ing", "ed", "es", "s", "ly", "er", "est"):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            base = w[: -len(suf)]
            v.add(base)
            v.add(base + "e")
            if len(base) >= 2 and base[-1] == base[-2]:
                v.add(base[:-1])
    return v


def normalize(tok):
    return tok.lower().replace("’", "'").strip("-'")


def source_vocab(texts):
    plain, numbers = set(), set()
    for text in texts:
        for tok in WORD.findall(text):
            n = normalize(tok)
            if not n:
                continue
            if NUMERIC.match(n):
                numbers.add(n.rstrip(".,").replace(",", ""))
            else:
                plain |= variants(n)
    return plain, numbers


def strip_noncontent(lines):
    """Blank out everything that is not prose. Line count is preserved."""
    out, in_fence, in_fm, in_refs, in_comment = [], False, False, False, False
    in_jsx = False  # a JSX component tag whose attributes span several lines
    for i, raw in enumerate(lines):
        s = raw.rstrip("\n")
        if i == 0 and s.strip() == "---":
            in_fm = True
            out.append("")
            continue
        if in_fm:
            if s.strip() == "---":
                in_fm = False
            out.append("")
            continue
        if re.match(r"^\s*(```|~~~)", s):
            in_fence = not in_fence
            out.append("")
            continue
        if re.match(r"^#{1,6}\s", s):
            in_refs = bool(re.search(r"\b(references|further reading|citations)\b", s, re.I))
        if in_fence or in_refs or re.match(r"^\s*import\s", s):
            out.append("")
            continue
        if in_jsx:                                   # inside <Component\n attr=... />
            if re.search(r"/?>\s*$", s):
                in_jsx = False
            out.append("")
            continue
        if re.match(r"^\s*<[A-Z][\w.]*\b", s) and not re.search(r">", s):
            in_jsx = True
            out.append("")
            continue
        if re.match(r"^\s*\[\^[^\]]+\]:", s):       # footnote definitions
            out.append("")
            continue
        # multi-line comments: {/* ... */} and <!-- ... -->
        if in_comment:
            end = re.search(r"\*/\}|-->", s)
            if not end:
                out.append("")
                continue
            s, in_comment = s[end.end():], False
        while True:
            start = re.search(r"\{/\*|<!--", s)
            if not start:
                break
            end = re.search(r"\*/\}|-->", s[start.end():])
            if end:
                s = s[:start.start()] + " " + s[start.end() + end.end():]
            else:
                s, in_comment = s[:start.start()], True
                break
        s = re.sub(r"</?[A-Z][\w.]*(\s+[\w-]+=(\"[^\"]*\"|'[^']*'|\{[^}]*\}))*\s*/?>", " ", s)  # jsx tags, before urls eat their '>'
        s = re.sub(r"`[^`]*`", " ", s)              # inline code
        s = re.sub(r"\[\^[^\]]+\]", " ", s)         # footnote markers
        s = re.sub(r"\]\([^)]*\)", "] ", s)         # link targets
        s = re.sub(r"https?://\S+", " ", s)
        s = re.sub(r"!\[[^\]]*\]", " ", s)          # image alt text
        s = re.sub(r"</?[A-Z][\w.]*[^>]*>", " ", s)  # jsx components + attrs
        out.append(s)
    return out


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("draft")
    ap.add_argument("--transcript", action="append", default=[],
                    help="a file of the author's verbatim answers (repeatable)")
    ap.add_argument("--source", action="append", default=[],
                    help="a named source whose words count as sourced (repeatable)")
    ap.add_argument("--sources", help="file listing sources, one path per line")
    ap.add_argument("--allow", help="file of words exempted by hand")
    ap.add_argument("--quiet", action="store_true", help="counts only")
    args = ap.parse_args()

    paths = list(args.transcript) + list(args.source)
    if args.sources and os.path.exists(args.sources):
        for line in read(args.sources).splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("http"):
                print(f"note: {line} is a URL; save a local copy to check its vocabulary",
                      file=sys.stderr)
                continue
            paths.append(line)

    if not args.transcript:
        print("error: at least one --transcript is required", file=sys.stderr)
        return 2

    texts, missing = [], []
    for p in paths:
        if os.path.exists(p):
            texts.append(read(p))
        else:
            missing.append(p)
    for p in missing:
        print(f"warning: source not found: {p}", file=sys.stderr)

    plain, numbers = source_vocab(texts)
    allowed = set()
    if args.allow and os.path.exists(args.allow):
        allowed = {normalize(w) for w in read(args.allow).split()}

    lines = strip_noncontent(read(args.draft).splitlines())
    raw = read(args.draft).splitlines()

    findings = []
    for n, line in enumerate(lines, 1):
        if not line.strip():
            continue
        toks = WORD.findall(line)
        for pos, tok in enumerate(toks):
            w = normalize(tok)
            if not w or w in STOP or w in allowed or len(w) < 2:
                continue
            if NUMERIC.match(w):
                if w.rstrip(".,").replace(",", "") not in numbers:
                    findings.append((n, tok, "number"))
                continue
            proper = tok[0].isupper() and pos > 0
            if proper:
                ok = w in plain
                kind = "proper noun"
            else:
                ok = bool(variants(w) & plain)
                kind = "word"
            if not ok:
                findings.append((n, tok, kind))

    if not args.quiet:
        by_line = {}
        for n, tok, kind in findings:
            by_line.setdefault(n, []).append((tok, kind))
        for n in sorted(by_line):
            ctx = raw[n - 1].strip()
            head = " (heading)" if ctx.startswith("#") else ""
            print(f"{args.draft}:{n}:{head} {ctx[:96]}")
            for tok, kind in by_line[n]:
                print(f"    unsourced {kind}: {tok}")

    if findings:
        print(f"\n{len(findings)} unsourced token(s) across "
              f"{len(set(f[0] for f in findings))} line(s)")
        print("Cut them, or ask the author the question that lets them say them.")
        return 1
    print(f"{args.draft}: every content word is sourced")
    return 0


if __name__ == "__main__":
    sys.exit(main())
