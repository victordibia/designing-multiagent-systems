# Skills

Agent skills from writing the book and its companion posts. A skill is a folder with a `SKILL.md` that tells a coding agent (Claude Code, and other agents that read the same format) how to do one kind of task, plus any scripts it runs.

| Skill | What it does |
| --- | --- |
| [blog-edit](blog-edit/) | Edits a blog post or technical write-up before it goes out: opening hook, ideas in order for a cold reader, repetition, vague headings, LLM-isms, unsourced claims. Five Python scripts report candidates; the agent reads and decides. |

## Install

Copy a skill folder into your agent's skills directory. For Claude Code:

```bash
git clone https://github.com/victordibia/designing-multiagent-systems.git
cp -r designing-multiagent-systems/skills/blog-edit ~/.claude/skills/
```

Then ask for an edit in plain words ("do a pass on draft.md"), or run the scripts directly:

```bash
cd ~/.claude/skills/blog-edit
python3 scripts/slopcheck.py path/to/draft.md
python3 scripts/sweep.py path/to/draft.md
python3 scripts/seriescheck.py path/to/posts/*.md
```

The scripts need Python 3.8 or later and no packages.

## Adapt it

The rules came from one writer's edits. Add your own as you correct the same thing twice: phrases in `RULES` (slopcheck.py) or `STOCK` (seriescheck.py), judgements in `SKILL.md`.
