#!/usr/bin/env python3
"""Mechanical check for constructions that make a draft read as generated.

Rules come from references/slop.md, which came from real edits to real posts.
Errors fail (exit 1). Warnings are a question, not a verdict.

    python3 slopcheck.py draft.md
    python3 slopcheck.py draft.md --warn-only
    python3 slopcheck.py --list
"""
import argparse
import re
import sys

ERROR, WARN = "error", "warn"

# (id, severity, pattern, message)
RULES = [
    ("em-dash", ERROR, r"[—–]",
     "em/en dash - use ' - ' or rewrite the sentence"),

    ("reveal", ERROR,
     r"\b(the key insight|what'?s actually happening|the real reason|"
     r"the core mechanism|here'?s the thing|let that sink in|make no mistake|"
     r"the part that (helps|matters|works|made it work)( the)? most|what (helps|matters) most)\b",
     "reveal framing - state the thing directly"),

    ("announce", ERROR,
     r"(^|[.!?]\s+|\*\*)\s*(the (pattern|lesson|takeaway|upshot|point)|bottom line)\s*:",
     "announcing instead of stating - bold the claim inline instead"),

    ("not-x-its-y", ERROR,
     r"\b(it'?s|this is|that'?s) not\b[^.!?]{1,70}?,\s*(it'?s|this is|that'?s)\b",
     "'it's not X, it's Y' - cut the contrast, state X"),

    ("not-just", ERROR,
     r"\b(is|are|was|were)(n'?t| not)\s+just\b|,\s*not (just|only)\b|\bnot just\b[^.!?]{1,70}?\bbut\b",
     "'X, not just Y' - same move, cut the contrast"),

    ("hedged-framing", ERROR,
     r"\b(it'?s worth noting|it'?s important to note|worth stating plainly|"
     r"one caveat worth|the nice (property|thing) (is|here))\b",
     "hedged framing - delete it and state the thing"),

    ("marketing", ERROR,
     r"\b(groundbreaking|revolutionary|game[- ]?chang(ing|er)|paradigm shift|"
     r"unprecedented|seamless(ly)?|effortless(ly)?|cutting[- ]edge|"
     r"implications are profound)\b",
     "marketing vocabulary"),

    ("straw-man", ERROR,
     r"\b(most (tutorials|articles|posts|guides|people) (fail|don'?t|never|miss)|"
     r"nobody (talks about|mentions|tells you)|everyone gets (this|it) wrong)\b",
     "straw-man setup - say what is true, do not invent a wrong crowd"),

    ("drama", ERROR,
     r"\b(sounds impossible|you'?d think (this|that) would be|"
     r"this should be simple|spoiler alert)\b",
     "drama-only setup - does the sentence pass 'is this true?'"),

    ("parallel-aphorism", ERROR,
     r"\bwhat (it|this|that) \w+ is\b[^.!?]{0,80};\s*what\b",
     "parallel aphorism - a rhythm, not a fact"),

    ("balanced-couplet", WARN,
     r"(?:The|This|It|What)\s[\w' ]{3,40};\s+(?:the|this|it|what)\s[\w' ]{3,40}[.!?]",
     "balanced semicolon couplet - restates the previous sentence with rhythm"),

    ("intensifier", WARN,
     r"\b(actually|really|basically|essentially|literally|truly|frankly|"
     r"genuinely|simply put|at the end of the day|when you think about it|"
     r"needless to say|of course)\b",
     "empty intensifier - the sentence is stronger without it"),

    ("llm-vocab", WARN,
     r"\b(delve|tapestry|testament to|myriad|plethora|realm|embark|elevate|"
     r"leverag(e|es|ing)\s+(the|a|an|our|your|this|these|their)|"
     r"robust|comprehensive|at its core|"
     r"fundamentally|crucially|notably|unlock(s|ing)?|"
     r"navigat(e|ing) the|a wide range of)\b",
     "vocabulary a model reaches for and most writers do not"),

    ("figurative-landscape", WARN,
     r"\b(the|this|today'?s|current) landscape\b",
     "figurative 'landscape'"),

    ("q-self-answer", WARN,
     r"\?\s+(Because|The answer\b)",
     "rhetorical question answering itself - ask it as a heading or state the fact"),
]

COMPILED = [(i, s, re.compile(p, re.I), m) for i, s, p, m in RULES]


def strip_noncontent(lines):
    """Blank out frontmatter, code, imports, URLs. Line count is preserved."""
    out, in_fence, in_fm, in_comment = [], False, False, False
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
        if in_fence or re.match(r"^\s*import\s", s):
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
        s = re.sub(r"`[^`]*`", " ", s)          # inline code
        s = re.sub(r"\]\([^)]*\)", "] ", s)     # link targets
        s = re.sub(r"https?://\S+", " ", s)     # bare urls
        out.append(s)
    return out


def paragraphs(lines):
    """Prose paragraphs only: no headings, lists, quotes, tables."""
    skip = re.compile(r"^\s*(#|[-*+]\s|>\s|\||\d+[.)]\s|<)")
    buf, start, out = [], 0, []
    for n, line in enumerate(lines, 1):
        if line.strip() and not skip.match(line):
            if not buf:
                start = n
            buf.append(line.strip())
        else:
            if buf:
                out.append((start, " ".join(buf)))
            buf = []
    if buf:
        out.append((start, " ".join(buf)))
    return out


def sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]


def check_staccato(paras):
    hits, run_min = [], 3
    for start, text in paras:
        run = 0
        for sent in sentences(text):
            if len(sent.split()) < 6:
                run += 1
                if run == run_min:
                    hits.append((start, "staccato", WARN,
                                 f"{run_min}+ consecutive sentences under 6 words",
                                 sent))
            else:
                run = 0
    return hits


TRICOLON = re.compile(r"\b(\w+(?:\s\w+)?),\s+(\w+(?:\s\w+)?),?\s+and\s+(\w+(?:\s\w+)?)\s*[.!?]")


def check_tricolon(paras):
    hits = []
    for start, text in paras:
        for sent in sentences(text):
            m = TRICOLON.search(sent)
            if m and all(len(g) <= 14 for g in m.groups()):
                hits.append((start, "tricolon", WARN,
                             "three short parallel items closing a sentence",
                             m.group(0)))
    return hits


HARDWRAP_SKIP = re.compile(r"^\s*(#|[-*+]\s|>\s|\||\d+[.)]\s|\[\^?\d|<|---|```)")


def check_hardwrap(lines):
    """Prose hard-wrapped at a fixed column. Paste it into Substack and the
    line breaks survive as ragged text."""
    hits, buf, start = [], [], 0
    def flush():
        if len(buf) >= 2 and max(len(x) for x in buf) <= 100:
            hits.append((start, "hard-wrap", ERROR,
                         f"prose hard-wrapped at ~{max(len(x) for x in buf)} cols "
                         f"({len(buf)} lines) - one paragraph, one line",
                         buf[0][:60]))
    for n, line in enumerate(lines, 1):
        if line.strip() and not HARDWRAP_SKIP.match(line):
            if not buf:
                start = n
            buf.append(line.rstrip())
        else:
            flush(); buf.clear()
    flush()
    return hits


# Headings that tease instead of naming what the section holds.
VAGUE_HEADING = re.compile(
    r"^#{1,6}\s+(what happens next|what happened next|the best part|the timeline|the twist|"
    r"the big picture|the road ahead|the journey|enter the|wrapping up|final thoughts|"
    r"the bottom line|the surprise|plot twist|the punchline|why it matters|the catch)\b",
    re.I)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("draft", nargs="?")
    ap.add_argument("--warn-only", action="store_true",
                    help="report everything, always exit 0")
    ap.add_argument("--list", action="store_true", help="print the rules")
    args = ap.parse_args()

    if args.list:
        for i, s, _, m in RULES:
            print(f"{s:5}  {i:20}  {m}")
        print(f"{WARN:5}  {'staccato':20}  3+ sentences under 6 words in a row")
        print(f"{WARN:5}  {'tricolon':20}  three short parallel items closing a sentence")
        print(f"{ERROR:5}  {'hard-wrap':20}  prose hard-wrapped at a fixed column")
        print(f"{ERROR:5}  {'heading-intensifier':20}  intensifier inside a heading")
        print(f"{WARN:5}  {'vague-heading':20}  heading that teases instead of naming the section")
        return 0
    if not args.draft:
        ap.error("draft path required")

    with open(args.draft, encoding="utf-8") as fh:
        raw = fh.readlines()
    lines = strip_noncontent(raw)

    hits = []
    for n, line in enumerate(lines, 1):
        for rid, sev, pat, msg in COMPILED:
            for m in pat.finditer(line):
                hits.append((n, rid, sev, msg, m.group(0).strip()))

    for n, line in enumerate(raw, 1):
        if re.match(r"^#{1,6}\s", line) and not lines[n-1].strip() == "":
            m = re.search(r"\b(actually|really|basically|essentially|literally|"
                          r"truly|genuinely|simply)\b", line, re.I)
            if m:
                hits.append((n, "heading-intensifier", ERROR,
                             "heading should be a plain, literal name",
                             m.group(0)))
            v = VAGUE_HEADING.search(line)
            if v:
                hits.append((n, "vague-heading", WARN,
                             "heading does not say what the section holds or found",
                             v.group(0).strip()))

    paras = paragraphs(lines)
    hits += check_staccato(paras)
    hits += check_tricolon(paras)
    hits += check_hardwrap(lines)
    hits.sort(key=lambda h: (h[0], h[1]))

    errors = sum(1 for h in hits if h[2] == ERROR)
    warns = len(hits) - errors

    for n, rid, sev, msg, found in hits:
        mark = "ERROR" if sev == ERROR else "warn "
        print(f"{args.draft}:{n}: {mark} [{rid}] {msg}")
        print(f"    {found!r}")

    if not hits:
        print(f"{args.draft}: clean")
    else:
        print(f"\n{errors} error(s), {warns} warning(s)")
    return 1 if errors and not args.warn_only else 0


if __name__ == "__main__":
    sys.exit(main())
