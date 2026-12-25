# Exam Simulator for Obsidian

**Write timed mock exams in Obsidian, keep every attempt as a note, and let spaced repetition tell you which tasks to practise next.**

Built by a student for real written university exams: free-text answers, calculations, exact points per question and a hard time limit. Works for any university, any subject and any language your pool is written in.

<!-- TODO: add a GIF of a running exam here: docs/demo.gif -->

## Why

Most quiz plugins are flashcards with a timer. University exams are different: you get a page per task, write free text or full calculations, and are graded per sub-question. Exam Simulator rebuilds that situation from a single Markdown note:

- **Exam screen like an online exam system**: countdown, one page per task, navigation bar, flag tasks, word count, autosave, automatic submission when the time is up. The clock keeps running if you close Obsidian.
- **Your past papers as a Markdown pool**: tasks, questions and exact points from headings. Tables, images, formulas and PDF pages (`![[paper.pdf#page=3]]`) render inside the exam.
- **Every attempt is a note**: your answers plus empty `Points earned:` lines, ready to grade by yourself, with a study partner or with an AI assistant.
- **Spaced repetition per task**: the overview shows what is due, weak, ungraded or never practised, and builds a review exam from it.
- **Code questions**: monospace answer box with Tab support.
- **English and German** interface (automatic from your Obsidian language).
- No account, no server, no tracking. Everything stays in your vault.

## Install

**From Community plugins** (after approval): Settings → Community plugins → Browse → search "Exam Simulator".

**Manual**: download `main.js`, `manifest.json` and `styles.css` from the [latest release](../../releases/latest) into `<your vault>/.obsidian/plugins/exam-simulator/`, then enable the plugin.

**BRAT**: add `heybrahim/exam-simulator` in the BRAT plugin.

## Quick start

1. Copy [`examples/Sample exam pool.md`](examples/Sample%20exam%20pool.md) into your vault.
2. Command palette → **Exam Simulator: Start full exam**.
3. Write, submit, grade the attempt note, then open **Exam Simulator: Open overview**.

## Pool format

One note per course. Frontmatter `type: exam-pool` marks it as a pool.

```markdown
---
type: exam-pool
module: Cost Accounting        # name in the overview
exam_points: 60                # size of a generated review exam
minutes_per_point: 1           # time limit = points × this value
output: Attempts/Cost Accounting   # where attempt notes are saved
---

# Exam: Winter term 2025

## 1. Break-even analysis
Task stem in Markdown: text, tables, images, $formulas$, ![[paper.pdf#page=2]]

### Question 1.1 [4]
Calculate the break-even quantity.

### Question 1.2 [6]
Explain the result.

## 2. Programming
### Question 2.1 [10] {code}
Write a function ...

%% Comments like this are hidden during the exam: sources, notes, solution hints for yourself. %%
```

| Element | Meaning |
|---|---|
| `# Exam: name` | one exam (a past paper or a mock exam) |
| `## title` | one task = one page; text below is the task stem |
| `### title [points]` | one question with its exact points (decimals like `[4,5]` work). Headings without points are ignored |
| `{code}` after the points | monospace answer box |
| `%% ... %%` | hidden during the exam |

Optional frontmatter:

| Key | Meaning |
|---|---|
| `order: 1` | position of the pool in the overview and pickers (lower first) |
| `hide_exams: Test 1, Draft` | hide exams whose title starts with one of these prefixes |
| `aids: calculator, open book` | allowed aids, shown before the start and in the exam header |
| `answer: code` / `code_language: java` | all answers as code / language for code blocks in attempts |

Allowed aids per exam: put a line `Aids: calculator, open book` (or `Hilfsmittel: ...`) directly below the `# Exam:` heading. It overrides the pool value and is shown in the overview, the exam picker, before the start and in the header.

Multiple choice: list the options as `a)`, `b)`, `c)` in the question text and type the letter into the answer box.

German keywords work too: `type: klausurpool`, `# Klausur:`, `modul`, `klausur_punkte`, `min_pro_punkt`, `ausgabe`, `reihenfolge`, `ausblenden`, `hilfsmittel`.

## Grading

After submitting, the attempt note looks like this:

```markdown
### Question 1.1 [Max. points: 4]
**Answer:**
> 4,000 units because ...

Points earned: 
Comment: 
```

Fill in a number after `Points earned:` for every question. When all questions of a task have points, the task counts as graded and gets its next review date.

**With an AI assistant** (Claude, ChatGPT, a local model, ...), give it the attempt note, your solution or lecture notes and a prompt like:

> Grade this exam attempt strictly like a university examiner. For every question fill in "Points earned:" with a number only and "Comment:" with the reason for every deduction and the source. Set `points`, `percent` and `status: graded` in the frontmatter. Do not change my answers.

## Review schedule

Per task, based on the last graded attempts:

| Last result | Next review |
|---|---|
| < 70 % | next day |
| 70–89 % | in 3 days |
| ≥ 90 % | in 7 days |
| ≥ 95 % twice in a row | in 14 days |

A task counts as **mastered** when the last attempt reached ≥ 95 %. **Start review** builds an exam of `exam_points` from due tasks (weakest first), then never practised, then ungraded tasks.

## Commands

| Command | What it does |
|---|---|
| Open overview | all pools, due tasks, ungraded attempts |
| Start full exam | pick one exam from a pool |
| Start single task | one task with its own time limit |
| Start review | mixed exam from due and weak tasks |
| Open running exam / Abort running exam | resume or stop (aborted attempts are kept but not counted) |

## Settings

Language, default minutes per point, warning before the end, collapse sidebars on start, global attempts folder.

## Tips

- Use the exact points and time of your real exam. If your exam has 60 points in 60 minutes, set `minutes_per_point: 1`.
- Keep sources and uncertainties in `%% comments %%` so your pool stays honest.
- Do not publish exam papers you are not allowed to share. Keep your pools in your private vault.

## Contributing

Issues and pull requests are welcome, especially translations and pool examples for other subjects. Please do not submit copyrighted exam papers.

## License

[MIT](LICENSE)
