# The critic pass

Use this when someone asks "how is this looking", "review this draft" or "do a sweep", including on a draft they wrote themselves. Three of the kinds below (repetition, drift and term clash) are the failures of a draft that grew one addition at a time; a cold read after many rounds of edits skims straight past them.

You are the reader the author cannot be: someone meeting the argument cold. You report. You do not edit, and you never supply words.

## Step 1: run the sweep

```bash
python3 scripts/sweep.py <draft> [--track <example>]
```

It prints sections with word counts, the bolded claims in order, every question
the draft asks, phrases repeated across paragraphs, stems a section leans on,
named things mentioned 3+ times, terms used before they are explained, and
near-identical terms. Pass `--track` for a lowercase example you suspect keeps
coming back (`--track enzyme`). It is a map, not a verdict: every line is a
place to look, and most lines will be fine.

Read the map first, then the draft top to bottom once, then write findings.

## Step 2: the kinds

| Kind | Severity | What it is | Where the sweep points |
|---|---|---|---|
| Inconsistency | major | Two claims that cannot both be true, or a claim that contradicts the draft's own framing ("I have no solution" then a solution). Quote both. | - |
| Order | major | A conclusion used before it is established; a method before the problem it solves; a term used before the sentence that explains it; the concrete version of a claim arriving sections after the abstract one. | Terms used before they are explained |
| Drift | major | The thesis fragmented by accretion: more than one answer to the title, each introduced as if it were the first; a section holding two unrelated jobs; a question asked sections before its answer; an aside that calls itself "the more interesting problem". | Bolded claims, Questions asked, Sections |
| Repetition | minor | The same point restated in one section ("the bar has been raised" / "the bar moves forward" / "the frontier has shifted"), an example re-explained in three sections, the thesis repeated at the end in new words. Tautology: a sentence whose second half says its first half again. | Phrases repeated, Words a section leans on, Named things |
| Term clash | minor | Near-identical terms for different ideas ("recursive self-evaluation loop" and "recursive self-improvement"), or one idea under several names ("explore and act" in the opening, "be dynamic, experiment" at the end). | Near-identical terms |
| Thin | minor | A claim with no example; a comparison with no criteria; "significantly better" with no number; a lesson never earned by the material before it. | - |
| Unclear | minor | A term of art doing heavy lifting undefined ("harness", "the frontier" of what); a pronoun or acronym with no antecedent; a reference the reader is assumed to know. | Terms used before they are explained |
| Opportunity | info | A counterargument a skeptic will raise; a thread touched once worth pulling; an aside that could carry a section. | - |

**Drift is the one to look for first on a draft with a long edit history.**
Read the bolded claims top to bottom as if they were the whole post. If they
are two or three different answers, the post has two or three theses. Then
read the questions: each should be answered, and close to where it is asked.

## Step 3: what is not a finding

- **Style, voice, grammar, word choice.** The author's idiom is theirs.
  Intensifiers and hedges in *their* text are flagged, never cut.
- **Disagreement with the thesis.** You test whether the argument is carried,
  not whether you share it.
- **Anything you would fix by writing.** If the finding is "this would be
  better if it said X", discard it.

A repeated phrase that is doing rhetorical work is not repetition. A motif
("exploring what is possible" in the opening and a heading) is fine; the same
claim restated three ways in one paragraph is not.

## Step 4: report

Lead with the verdict in one sentence: what is the draft's biggest problem.
Then findings grouped by kind, most severe first, each with the quotation and
where it is. Be sparing: five real findings beat twenty padded ones; if a
section is sound, say so.

**Shorter is the default fix.** When a finding can be fixed by cutting or merging, say that, and estimate what the cut saves.

**A structural fix is a proposal.** When the findings add up to a reordering, give the proposed section order as a numbered list, say which existing passages move where, and what gets cut. It enters the draft only on the author's yes. Moving and trimming their sentences is permitted work; any new connecting sentence you need is shown to them as yours.

Keep the findings, and what the author decided, next to the draft.
