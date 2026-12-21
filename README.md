# EdTech AI Research

**Open the reading tracker: https://snehasharma76.github.io/edtech-research/**

## Why this repo exists

I am building [DevCompass](https://devcompass.ai), an AI education and training platform. This repo is my public research log for that work. I read the evidence on AI tutoring and learning, write down what I will change in the product because of each paper, and track my reading so I keep going every day.

How it feeds the product:

- **Papers to decisions.** Each paper ends with one product decision: what to change, test or build.
- **Decisions to builds.** Each phase ends with a small build task, such as tutor design rules or scoring real tutor replies.
- **Notes stay public.** My notes, resources and reading order are here for anyone building in AI and education.

Everything here is my own reading and opinion. It is a working notebook, not a finished guide.

A working notebook for building an AI education product: the papers I am reading, my notes on each, the tools and datasets I use, and a reading tracker that keeps me on schedule.

It is built for one person doing research while building. Everything is plain files, so it works in any editor and any browser, with nothing to install.

## What is in this repo

```
index.html            The reading tracker (GitHub Pages serves this)
tracker/
  papers.js           The reading list and its order. Edit this to add or reorder papers
  logic.js            Scheduling, streak and merge rules (tested)
  sync.js             Optional sync across devices through the GitHub API
  app.js, styles.css  The page itself
notes/
  TEMPLATE.md         Copy this for a new paper
  papers/             One notes file per paper, numbered in reading order
resources/            Tools, datasets and collections worth knowing, including Stanford SCALE
docs/sync-setup.md    Step-by-step token setup for syncing across devices
tests/                Run with: node tests/logic.test.js
```

## The reading tracker

Open `index.html` in a browser, or visit the live page after you turn on GitHub Pages (see below).

- **Busy-day button.** One tap logs your daily minimum, 10 pages by default, so a bad day still counts.
- **Streak and calendar.** A day counts when you reach the minimum. An eight-week calendar shows the pattern.
- **Reading order.** 19 items in four phases. Pages you log go to the next unfinished paper, or to one you pick.
- **Timeline.** Finish dates at your minimum pace and at your planned pace, and whether you are ahead of or behind plan.
- **Notes links.** Each paper links to its notes file in this repo.
- **Today's pages.** The tracker tells you the exact pages to read, such as "Bloom pages 11 to 13, then Kestin pages 1 to 7", and where to resume in each paper.
- **One decision per paper.** When a paper is finished, write what you will change, test or build. The paper shows "Needs decision" until you do.
- **Build task per phase.** At the end of phases 1 to 3, one small build task that unlocks when the papers are done.
- **Focused read.** For long papers, one tap switches to a shorter page count and shows which parts to read.
- **Recall check.** 3 and 14 days after you write a decision, a short check appears: main claim, evidence, and whether you acted on the decision.
- **Phone app and reminder.** Add the page to your home screen, and download a daily calendar reminder.
- **Rest day and catch-up.** One rest day per week keeps your streak. If you fall a full day behind plan, you get two simple options instead of a warning.
- **Weekly review.** Pages read, decisions written and a plan for next week. Copy it as markdown into your notes.
- **Sync across devices.** Optional. Your progress is saved to a file in a GitHub repo, so your phone and laptop agree. See [docs/sync-setup.md](docs/sync-setup.md).

The required papers add up to about 469 pages. Including the optional ones it is about 569. Page counts marked ~ are estimates. Type the real number into the tracker to correct one.

To run it locally with a small web server instead of opening the file:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Reading order

- **Phase 1: Evidence.** What helps learning and what hurts it.
- **Phase 2: Design and measure.** How to build a tutor and test it before release.
- **Phase 3: Build the agent.** Knowledge model, agent loop, memory, evaluation.
- **Phase 4: Optional extras.** Read after the main sequence.

| # | Phase | Paper | Authors and year | Pages | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | [The 2 Sigma Problem](https://web.mit.edu/5.95/readings/bloom-two-sigma.pdf) | Bloom, 1984 | 13 | [notes](notes/papers/01-bloom-2-sigma-problem.md) |
| 2 | 1 | [AI Tutoring Outperforms In-Class Active Learning](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/) | Kestin et al., Scientific Reports 2025 | ~12 | [notes](notes/papers/02-kestin-ai-tutoring-vs-active-learning.md) |
| 3 | 1 | [Generative AI Without Guardrails Can Harm Learning](https://papers.ssrn.com/abstract=4895486) | Bastani et al., PNAS 2025 | 68 | [notes](notes/papers/03-bastani-ai-without-guardrails.md) |
| 4 | 1 | [Tutor CoPilot](https://arxiv.org/abs/2410.03017) | Wang et al., 2024 | ~25 | [notes](notes/papers/04-tutor-copilot.md) |
| 5 | 1 | [OECD Digital Education Outlook 2026](https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en.html) | OECD, 2026 | ~40 | [notes](notes/papers/05-oecd-digital-education-outlook-2026.md) |
| 6 | 2 | [Towards Responsible Development of Generative AI for Education](https://arxiv.org/abs/2407.12687) | Jurenka et al., Google, 2024 | ~40 | [notes](notes/papers/06-learnlm-responsible-genai-education.md) |
| 7 | 2 | [From Problem-Solving to Teaching Problem-Solving](https://arxiv.org/abs/2505.15607) | Dinucu-Jianu et al., EMNLP 2025 | ~30 | [notes](notes/papers/07-pedagogical-rl.md) |
| 8 | 2 | [MathTutorBench](https://arxiv.org/abs/2502.18940) | Macina et al., 2025 | ~30 | [notes](notes/papers/08-mathtutorbench.md) |
| 9 | 2 | [Unifying AI Tutor Evaluation (MRBench)](https://arxiv.org/abs/2412.09416) | Maurya et al., 2024 | ~25 | [notes](notes/papers/09-mrbench-tutor-evaluation.md) |
| 10 | 2 | [AI Tutoring Can Safely and Effectively Support Students](https://arxiv.org/abs/2512.23633) | LearnLM Team and Eedi, Dec 2025 | ~50 | [notes](notes/papers/10-learnlm-eedi-exploratory-rct.md) |
| 11 | 2 | [Measuring the Impact of AI Tutoring (expanded RCT)](https://services.google.com/fh/files/misc/learnlm_oct26.pdf) | LearnLM Team and Eedi, Oct 2026 | ~60 | [notes](notes/papers/11-learnlm-eedi-expanded-rct.md) |
| 12 | 3 | [Deep Knowledge Tracing](https://arxiv.org/abs/1506.05908) | Piech et al., 2015 | ~9 | [notes](notes/papers/12-deep-knowledge-tracing.md) |
| 13 | 3 | [ReAct](https://arxiv.org/abs/2210.03629) | Yao et al., 2022 | ~20 | [notes](notes/papers/13-react.md) |
| 14 | 3 | [Generative Agents](https://arxiv.org/abs/2304.03442) | Park et al., 2023 | ~22 | [notes](notes/papers/14-generative-agents.md) |
| 15 | 3 | [Judging LLM-as-a-Judge](https://arxiv.org/abs/2306.05685) | Zheng et al., 2023 | ~25 | [notes](notes/papers/15-llm-as-a-judge.md) |
| 16 | 4 | [Guidance for Generative AI in Education and Research](https://doi.org/10.54675/EWZM9535) | UNESCO, 2023 | ~48 (optional) | [notes](notes/papers/16-unesco-genai-guidance.md) |
| 17 | 4 | [KMP-Bench](https://arxiv.org/abs/2603.02775) | 2026 | ~20 (optional) | [notes](notes/papers/17-kmp-bench.md) |
| 18 | 4 | [Retrieval-Augmented Generation](https://arxiv.org/abs/2005.11401) | Lewis et al., 2020 | ~19 (optional) | [notes](notes/papers/18-rag.md) |
| 19 | 4 | [MemGPT](https://arxiv.org/abs/2310.08560) | Packer et al., 2023 | ~13 (optional) | [notes](notes/papers/19-memgpt.md) |

## Take notes as you read

Each paper has a notes file in `notes/papers/` with the same headings: key claims, how they tested it, what I would use in my product, and open questions. Fill it in while you read and change the status line when you finish. See [notes/README.md](notes/README.md).

## Add more research

This repo is meant to grow with the product. To add a new area:

1. Make a folder at the top level, for example `market/` or `experiments/`.
2. Put a `README.md` in it that says what the folder is for.
3. Add a line for it in the tree above.

To add a paper to the tracker, add an entry to `tracker/papers.js`, copy `notes/TEMPLATE.md` into `notes/papers/` with a matching file name, and run the tests.

## Resources

- [Stanford SCALE research repository](https://scale.stanford.edu/ai/repository): Searchable database of research on generative AI in education, from the SCALE Initiative at Stanford. Filter by use, such as tutoring or assessment, to find the next paper.
- [Google LearnLM](https://cloud.google.com/solutions/learnlm): Google's learning-tuned models, trial results and technical reports.
- [Eedi](https://www.eedi.com/): The maths platform where the LearnLM classroom trials ran.
- [PedagogicalRL code](https://github.com/eth-lre/PedagogicalRL): Code for "From Problem-Solving to Teaching Problem-Solving".
- [MRBench code and data](https://github.com/kaushal0494/UnifyingAITutorEvaluation): Benchmark data and code for the AI tutor evaluation taxonomy.

The full list, with tips on using the Stanford SCALE repository, is in [resources/README.md](resources/README.md).

## Turn on GitHub Pages

After pushing to GitHub, run this with your own username in place of `YOUR_GITHUB_USERNAME`:

```
gh api -X POST repos/YOUR_GITHUB_USERNAME/edtech-research/pages -f "source[branch]=main" -f "source[path]=/"
```

The tracker will be at `https://YOUR_GITHUB_USERNAME.github.io/edtech-research/` within a minute or two.

## Tests

```
node tests/logic.test.js
```

The tests check the reading order, how pages spill from one paper to the next, finish dates, streaks, and that two devices merge without losing or resurrecting entries.

## Privacy

Progress is stored in your browser, and in the GitHub file only if you turn on sync. The sync token never leaves your browser. In a public repo the progress file is public too. It holds only page counts and dates. See [docs/sync-setup.md](docs/sync-setup.md) to keep it in a separate private repo instead.
