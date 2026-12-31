# The slop list

Every entry here came from a real edit to a real post, or from a rule written down after making the same edit too many times. Replace or extend it with your own.

`scripts/slopcheck.py` catches the mechanical ones. The rest are yours to
catch while composing.

---

## Errors (the script fails the build on these)

### Em dashes and en dashes

Use ` - ` or rewrite the sentence. Never `—`, never `–`. In this list's source edits it was the single most reliable tell.

### The reveal constructions

Phrases that stall or oversell instead of stating. If it is important, the
reader will notice.

| Banned | Fix |
|---|---|
| "the key insight is..." | state the insight |
| "what's actually happening is..." | state what happens |
| "the real reason is..." | state the reason |
| "the core mechanism is..." | state the mechanism |
| "here's the thing" | delete |
| "let that sink in" | delete |
| "make no mistake" | delete |

### The announce constructions

`The pattern:` / `The lesson:` / `The takeaway:` / `The upshot:` /
`Bottom line:` are generic filler that announce instead of stating.

```
bad:   The pattern: every recovery path has a circuit breaker.
good:  Every recovery path has a circuit breaker.
```

For a key claim, **bold it inline** inside the paragraph and continue with the
supporting detail:

```
**Every recovery path needs a circuit breaker.** Without one, 1,279 sessions
ran 50+ consecutive failures before anyone noticed.
```

### The contrast constructions

"It's not X, it's Y" / "X, not just Y" / "isn't just about X, it's about Y".
Same move each time. Cut the contrast, state X.

```
bad:   This is already shipping, not just spec text.
good:  As of writing, X ships in the Python and TypeScript SDKs.
```

### Hedged framing

"One caveat worth stating plainly: ..." -> state the caveat.
"The nice property is that any instance can pick up the retry" -> "Any
instance can pick up the retry."
"It's worth noting that" / "It's important to note that" -> delete, then
state.

### Hard-wrapped prose

**One paragraph is one line.** Never wrap prose at 72, 76 or 80 columns.

Markdown does not care, but many editors (Substack among them) do: hard breaks survive the paste and
the post comes out ragged. It also makes every future diff useless, because
changing one word rewraps the whole block.

`scripts/unwrap.py <file>` fixes a file that already has it. Headings, list items, tables, code fences, reference entries and HTML comments are left alone.

### Empty intensifiers

actually, really, basically, essentially, literally, truly, frankly,
genuinely, "of course", "needless to say", "at the end of the day".

They add emphasis and no information. Every one of them can be deleted without
changing the meaning of the sentence, which is the test.

**In a heading this is an error, not a warning.** A section name is a label,
not a sentence with attitude. "How it actually worked" becomes "The Multi-Agent
Architecture". Plain, literal, and correct: the name says what the section
contains and nothing else.

```
bad:   ## How it actually works
bad:   ## What's really going on here
good:  ## The Multi-Agent Architecture
good:  ## Agents need explicit roles and shared state
```

### Marketing vocabulary

groundbreaking, revolutionary, game-changing, paradigm shift, unprecedented,
seamless, effortless, cutting-edge, state-of-the-art (as praise rather than as
a benchmark position), "the implications are profound".

### Straw-man setup

"Most tutorials fail to...", "nobody talks about...", "everyone gets this
wrong". Say what is true; do not invent a wrong crowd to be right against.

### Drama-only setup

"Sounds impossible." "You'd think this would be easy." A sentence whose only
job is to make the next sentence feel bigger. Every sentence has to pass
"is this true?", and these mostly do not.

### Vague headings (warning)

"What happens next", "The timeline", "The best part", "The twist", "Final thoughts". A heading names what the section holds, or what was done and what came of it.

```
bad:   ## The twist
bad:   ## Three attempts, then an engineer takes over   (narrates; names no concept)
good:  ## Limit retries and define an escalation path
```

---

## Warnings (judgement, not verdict)

### LLM vocabulary

delve, tapestry, testament to, landscape (figurative), realm, unlock, harness
(verb), elevate, embark, navigate (figurative), leverage (verb), robust,
powerful, comprehensive, at its core, fundamentally, crucially, notably,
myriad, plethora, "a wide range of".

None of these are banned words. All of them are words a model reaches for and most writers do not.

### Staccato

Three or more consecutive sentences under six words. Reads as a model doing emphasis. Write full paragraphs; compression is not concision.

### Tricolon

"Faster, cheaper, simpler." Three parallel short items closing a sentence.
One is fine. A page of them is a tell.

### Rhetorical question answering itself

"Why? Because the session lived on one instance." Ask the question as a
heading, or state the fact. Not both in one breath.

### Aphoristic closer

An essay that ends on a flourish instead of on status. End with where the thing stands.

### Parallel aphorism

"What it removes is X; what it buys is Y." A rhythm standing in for a fact.

---

## Not slop, do not "fix"

- Repetition doing rhetorical work.
- A sentence fragment the author wrote on purpose.
- The author's regionalisms and grammatical habits.
- Contractions, "so", "and" at the start of a sentence.
- A short sentence of the author's that is carrying weight.

---

## Positive rules

- **Lead with the payoff, then the mechanism.** "MCP servers are now ordinary
  HTTP services you can load-balance and scale" before "the initialize
  handshake is gone".
- **Explain the mechanism instead of characterising it.** Not "that session
  was the thing that made horizontal deployment hard" but "the session lived
  on one instance, so every request had to route back to it (sticky routing)".
- **Introduce before the definite article.** A surface, app, or concept gets
  named and described before "the optimizer" refers to it.
- **Overview before zoom-in**, and end the overview by promising the zoom-ins.
- **Link on first mention**, not a later occurrence.
- **Cite the source for any SDK or spec fact**, ideally a tag-pinned permalink.
  State released vs unreleased explicitly.
- **No borrowed quotes you then hedge.** "Sharper than I would put it" means
  say it in your own words or cut it.
- **No vendor jabs.** Generalise the vendor when the point is architectural.
