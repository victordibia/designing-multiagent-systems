#!/usr/bin/env python3
"""Join hard-wrapped prose back into one line per paragraph.

    python3 unwrap.py draft.md            # in place
    python3 unwrap.py draft.md --stdout   # preview

Left alone: headings, list items (continuations fold into their bullet),
tables, code fences, horizontal rules, reference entries, and a leading
HTML comment block.
"""
import argparse, pathlib, re, sys

KEEP = ("#", "|", "---", "***", "===")


def unwrap(src):
    m = re.match(r"^<!--.*?-->\n", src, re.S)
    head, body = (m.group(0), src[m.end():]) if m else ("", src)
    out = []
    for blk in body.split("\n\n"):
        lines = blk.split("\n")
        if not blk.strip() or any(l.lstrip().startswith("```") for l in lines):
            out.append(blk); continue
        first = lines[0].lstrip()
        if first.startswith(KEEP) or re.match(r"^\[\^?\d+\]", first):
            out.append(blk); continue
        if re.match(r"^\s*[-*+]\s|^\s*\d+[.)]\s", first):
            items, cur = [], ""
            for l in lines:
                if re.match(r"^\s*[-*+]\s|^\s*\d+[.)]\s", l):
                    if cur:
                        items.append(cur)
                    cur = l.rstrip()
                else:
                    cur += " " + l.strip()
            if cur:
                items.append(cur)
            out.append("\n".join(items)); continue
        out.append(" ".join(l.strip() for l in lines))
    return head + "\n\n".join(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("path")
    ap.add_argument("--stdout", action="store_true")
    a = ap.parse_args()
    p = pathlib.Path(a.path)
    src = p.read_text(encoding="utf-8")
    res = unwrap(src)
    if a.stdout:
        sys.stdout.write(res)
    elif res != src:
        p.write_text(res, encoding="utf-8")
        print(f"{p}: unwrapped")
    else:
        print(f"{p}: already one line per paragraph")


if __name__ == "__main__":
    main()
