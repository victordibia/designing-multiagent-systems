---
name: blog-edit
description: Edit a blog post, newsletter issue or technical article before it goes out, including drafts an agent wrote from a long working session. Checks for an opening hook, a reader who arrives cold, repetition inside a post and across a series, headings that tease instead of name, LLM-isms, and unsourced claims. Fixes what is safe to fix and proposes the rest. Use when a draft is written, reviewed, tightened or about to be shared, even if the request is only "do a pass", "is this clear" or "remove the AI voice". Not for code comments, READMEs, commit messages or academic papers.
---

# Blog edit

Agents are good at building and running experiments, and weak at writing up the results. The drafts they produce tend to fail in the same four ways:

1. **No opening hook.** The best hooks come from battle scars and earlier experience, which the agent does not have, so even when asked for one, the opening is empty.
2. **Ideas out of order.** The draft assumes the reader sat through the multi-day conversation that produced the result, and never builds the concepts up.
3. **Duplication.** The same point appears in several sections. It does not respect the reader's time, and with attention already overloaded by generated content, brevity matters.
4. **Embellished headings.** "What happens next", "The timeline", "The best part". Worse, headings that do not say what was done, what came of it, or what the section is about.

This skill is a checklist and five scripts for those failures and the smaller ones around them. The job is a post that a stranger can follow, that says each thing once, and that sounds like its author. Read the whole draft before changing any of it.

## Whose words are they

Find this out first, because it decides what you may do.

- **The author's words** (typed, dictated, or already approved): propose changes as before and after, with a reason. Do not apply them.
- **Text an agent wrote**, including anything marked as a stand-in: edit it freely. Keep every stand-in marker, and update what it says is needed if the text around it changes.
- **Not sure**: treat it as the author's.

Never invent an experience, a conversation, a feeling or a number to make a passage better. If something is missing, ask one question or leave a marker.

## The passes, in this order

Order matters. Polishing sentences in a section that should be cut is wasted work.

### 1. Hook and anchor story

The opening says why now, from something the author lived through, before it says what the post contains. Opening with the table of contents ("In this post I'll cover...") is the most common failure.

Each post then follows one concrete case. It appears in the first few paragraphs, the main sections return to it, and the conclusion comes back to it with something the reader now understands.

- Use something that happened, with its details: what was asked for, what broke, how long it took. "A bookmark titled Café à Paris crashed the app" is an anchor. "An alert at night" is not.
- Look for it in the notes, the transcript, the repository and the pull requests before asking.
- If only an invented case fits, say in the text that it is an example.
- One anchor per post. Other stories get a sentence, or go to the post that owns them.
- A section the anchor cannot help with may stand without it. If most sections cannot use it, it is the wrong anchor.

Write the choice in the frontmatter as `anchor: word|word`, using words that only appear when the story is told. `seriescheck.py` reports where they show up.

If the author has not given a hook, do not write one. Ask what made them want to write this.

### 2. A reader who arrives cold

Assume they came from a search result, have not read the other posts, and were not in the working session.

- The main noun of the post is defined in one plain sentence near the top. In a series, every post defines it, in a different sentence each time.
- Every term is explained in a few words where it first appears. Expand acronyms. A product name says what the product is.
- Nothing is called "the X" before X has been introduced.
- Problem first, then what was done, then what it means. A result never arrives before the question it answers.
- A number needs what it counts and what it is compared with.
- Each figure makes sense on its own with its caption.

### 3. Say it once

- Inside a post: the TL;DR may repeat the body, and nothing else may. A caveat is stated once, where it applies.
- Across a series: each story, number and definition has one post that owns it. Others give it a clause and point to that post. List the owners before editing.
- For each paragraph ask what it does, whether another one already does it, and what would be lost without it. Shorter is the default fix.

### 4. Headings and clarity

- A heading names what the section holds, or states what was done and what came of it, in plain words. State the technical concept and the claim: "Limit retries and define an escalation path" beats "The twist". Do not narrate events either: "Three attempts, then an engineer takes over" names no concept.
- Conventional headings. A question as a heading only when the section answers it directly.
- One idea per paragraph. Ordinary words. Replace a label with the thing: "a stricter profile" becomes what it turns on.
- If a sentence needs reading twice, split it or give an example.

### 5. LLM-isms

`slopcheck.py` finds banned phrases, and a draft can pass it and still read as generated. Also look for these, which only show up across several paragraphs or posts:

- The same opening and closing formula: "In this post I'll", "I'd like to hear", "If you are building".
- Announcing honesty or clarity: "I should be clear", "to be honest".
- Paragraphs that end on a short saying. Cut it, or replace it with the fact.
- Groups of three, by habit.
- Every paragraph with the same shape, or every section with one bold line.
- Modesty repeated in each section.
- An abstract setup before the concrete thing. Delete the setup.

Vary what you fix. Ten posts that all end in the same new way have the same problem.

### 6. Facts and safety

- Each number and claim about others is checked against its source and linked at first mention.
- Dates, "live" and "planned" are still true today.
- A test, a stand-in or a simulation is called that.
- Nothing about an employer, a private conversation, a private repository or a real person's data. Check the framing as well as the names.
- Say what was not tested, once.

## Scripts

Run them from this folder, before and after editing. They find candidates; reading decides. A lower count is not the goal.

```bash
python3 scripts/slopcheck.py draft.md           # banned phrases and vague headings; errors must reach zero
python3 scripts/sweep.py draft.md               # map of one post: sections, bold claims, repeated phrases, terms used early
python3 scripts/seriescheck.py posts/*.md       # anchor coverage, stock phrases, numbers and phrases shared between posts
python3 scripts/unwrap.py draft.md              # join hard-wrapped lines, one paragraph per line
python3 scripts/provenance.py draft.md --transcript notes.md --sources sources.txt
```

`provenance.py` is for a draft an agent composed from the author's own words (an interview transcript, dictated notes): it lists every content word in the draft that appears in neither the transcript nor a named source. Do not fix a hit by adding the word to the transcript. Cut it, or ask the author the question that lets them say it.

`references/slop.md` holds the full list with fixes. `references/critic.md` is the rubric for a review that reports findings without rewriting.

## Finish

1. Read the result from the top once more as the cold reader.
2. Check that figures, links and markers survived.
3. Report in a few lines: the anchor, what was cut or merged, facts corrected, what still needs the author, and the before and after counts.

## Make it yours

The rules here came from one writer's edits. Yours will differ. When you correct the same thing twice, add it: a phrase goes in `RULES` in `slopcheck.py` or `STOCK` in `seriescheck.py`, a judgement goes in this file. The skill improves as it learns your taste.

Revisit the rules periodically, and whenever you move to a new model. As models get better, they stop making some of these mistakes. Run the skill on a few recent drafts, and remove the rules and instructions that no longer find anything.
