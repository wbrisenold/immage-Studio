# Local instructions

Read `AGENTS.local.md` in this directory when it exists. It contains personal,
machine-specific instructions and is intentionally excluded from Git. Keep
shared project instructions in this tracked file so all agents can find them.

# Release notes

Update `RELEASE_NOTES.md` for user-visible changes, including performance work.
Add entries to the current unreleased or experimental section and describe the
final behavior; remove or revise entries when features are changed or removed.

Follow the format of previous releases:

- Keep version titles as Markdown level-two headings.
- Use plain section labels: `Improvements`, `Performance`, and `Bug fixes`.
  Include only sections that have entries.
- Put performance changes under `Performance`, other new features and
  enhancements under `Improvements`, and corrections under `Bug fixes`.
- Order entries in `Improvements` from highest to lowest user impact.
- Credit contributors and bug reporters in the entries for the changes they
  contributed to or the bugs they reported.
- Leave a blank line before each section's bullet list, use contiguous bullets
  without blank lines between entries, and wrap continuation lines with two
  spaces of indentation.
- Release notes and the user guide in `app/docs/` are read by end users: say
  what they see and can do, without internals (event names, thresholds, data
  structures, mechanisms). Technical detail belongs in `app/docs/dev/`.
- Write concise descriptions of what changes for the user. Group related commits
  into one entry where useful; release notes do not need one bullet per commit.
- Commit the release notes in the same commit as the change they describe, not
  in a commit of their own. `darktable/AGENTS.md` asks for a separate
  `RELEASE_NOTES.md` commit; that applies only to darktable's own
  `RELEASE_NOTES.md`, for changes sent upstream to darktable.

# Documentation

Whenever adding or changing a feature, update the user guide in `app/docs/`
as part of the same change. Describe the final behavior, settings and
interactions for users, and revise outdated related guides and the project README.
Documentation updates are required alongside the release notes.

## Write the user guide for photographers

Use [Diátaxis](https://diataxis.fr/) as a writing model. Give each page or
section one job. Keep the guide navigation familiar to photographers, with
Getting started, Library, Editing, Sharing, and Reference.

- **Getting started** teaches one complete first edit. Start with a photo,
  make a visible change, and export a copy. Give the reader one path to follow.
- **How-to guides** start with a photographic result, such as **Straighten a
  horizon**. Put the common path first. Add an alternate path where the choice
  matters, such as straightening a horizon by hand when Auto follows a ridge.
- **Reference** answers lookup questions. Use short lists or small tables for
  options, defaults, shortcuts, and supported formats. Link to the relevant
  entry from the task.
- **Explanation** helps photographers make a choice, such as when to use a
  virtual copy. Give it a named section or page that tasks can link to.

### How-to writing rules

- Open with the outcome in one sentence. Mention a prerequisite only when
  readers need it to begin, such as connecting a camera or selecting photos.
- Use a numbered list for a sequence. Start each step with an action, use
  **bold** for exact Immage labels, and describe controls by what readers can
  see. Name the control before giving an optional shortcut. State what the
  reader should see after a key step or when the task is complete.
- Assume readers know photography. Use terms like RAW, shadows, and aspect
  ratio. Explain Immage-specific terms in plain language where they first
  matter. Describe defaults, limits, and file changes when they affect the
  reader's choices. Keep implementation details in `app/docs/dev/`.
- Write for translation. Use short sentences, common words, and direct
  verbs. Give each sentence one main idea. Use the same term for the same
  tool or action throughout the guide. Repeat the name of a control or photo
  when a pronoun could be unclear. Avoid idioms, slang, and wordplay.
- Use a current Immage screenshot when control placement is hard to describe,
  or a before/after pair when the result is easier to see. Crop to the relevant
  area and write alt text that identifies what to look for. Keep the steps
  usable without the image.
- Move long option lists, uncommon cases, and detailed explanations to their
  own sections. Keep prerequisites and consequences at the step they affect.
  If a longer page covers several tasks, give each a findable task heading.

### Worked example

This is a how-to section for the existing Crop page. A standalone task uses
the same structure with a level-one heading.

> ## Straighten a horizon
>
> Level a tilted horizon by drawing a line along it.
>
> 1. Open your photo and select **Crop** in the tool rail.
> 2. Click the ruler button in the **Crop** panel. Drag along the horizon
>    and release. The photo rotates to make that line level.
> 3. Check the edges of the crop and select **Done** to apply the frame.

### Apply the format as pages change

Start with one common task on an existing page. Move useful details into
reference or explanation as you edit. Keep existing page URLs and linked
section anchors working. When adding a page, update the **Contents** list in
`app/docs/README.md`, which also drives the website sidebar. Check the text
against the current UI, then verify the links, headings, and image paths.

## Developer documentation

Developer documentation in `app/docs/dev/` is updated in the same change too:

- A new source file gets its line in `code-map.md` and its entry in
  `architecture.md`; a renamed, moved or removed file is updated in both.
- A new feature, process, store or data path gets its place in the dev docs:
  a section in `architecture.md`, or its own design page linked from
  `README.md` and the code map when it is large.
- When a change alters what a diagram in `app/docs/dev/diagrams/` shows (a
  block, a data path, a command or a storage location), edit its spec in
  `build_diagrams.py` and rerun
  `python3 -I app/docs/dev/diagrams/build_diagrams.py` in the same change;
  edits made only in an `.excalidraw` file are lost on the next run.
- Before committing a feature, check that every new file is named in
  `code-map.md` and `architecture.md`.

Keep agent implementation notes, status, verification run notes and handoffs in
the gitignored `notes/` directory. Do not add these to `app/docs/`; that directory
is reserved for user-facing documentation.

# Languages in every feature

Immage ships several interface languages (catalogs in `app/src/locales/`; rules in
`app/docs/dev/i18n.md`). Every feature or change that adds or alters user-visible
text must be translated in the same commit:

- Put all interface text through `t()`; no literal strings in components, status
  messages, titles, aria labels or placeholders.
- Add each new key to `en.json` and to every other catalog in `app/src/locales/`,
  with real translations, not English copies. Counts use plural keys
  (`_one`/`_other`); remove keys the change makes dead from every catalog.
- Format dates and numbers with the i18n helpers (`formatDate`, `formatNumber`),
  match shortcuts by `e.code` rather than the typed character, and prefer logical
  CSS properties (`inset-inline-*`, `margin-inline-*`) so right-to-left can mirror.
- Run `node --test verify/locales.test.mjs` before committing. When briefing an
  agent on a feature, include this rule in its brief.

# darktable rendering

Immage renders exactly as its pinned darktable revision does, including
upstream migrations, legacy paths, quirks and bugs. Do not patch upstream
darktable bugs in `patches/darktable-engine.patch` or the submodule; they are
inherited until a pin move brings the fix. Workarounds in Immage's own engine
code are fine. Read the rendering policy in `app/docs/dev/darktable-pin.md`
before moving the pin or changing how a module renders.

# Basic shows part of a module

A Basic control describes only some of its darktable module's settings. The
Advanced card, a preset or an imported edit can hold others. Any feature that
reads an edit from Basic's values and writes it elsewhere (copy, paste,
presets, sync, reset, undo, export of settings) must account for the rest:

- Never treat Basic's values as the whole module, or "Basic has a control for
  it" as "Basic covers it". Compare the module's real settings with what Basic
  would write (`Session.moduleEdit`), and carry the difference.
- Take the list of settings from darktable's schema (`module_schema`), not from
  a list kept by hand, so new modules and settings are included.
- Keep what belongs to one photo with that photo: camera, lens, white balance
  and framing data. Name each such setting in `photoField`
  (`advancedEdits.ts`) with the reason.
- Put every Basic control in a Copy Settings group (`COPY_GROUPS`), including
  one dragged on the photo rather than shown as a slider.
- Never drop a setting silently. If it cannot be carried, tell the user or
  document it in the user guide.
- Test the round trip on the real engine: start from an edit Basic cannot
  describe, and compare the module's settings, not Basic's values. Cover a
  target that already holds such an edit, and undo.

`Session.copyAdvanced` and `copyAgx` are the pattern to follow. When adding or
changing a Basic control, a module or anything that carries edits, run
`node --test verify/copy-advanced.test.mjs verify/batch-paste.test.mjs`. `COPY_SHARD=1/3` (2/3, 3/3) splits the first file's long test between
processes. An exception added to those tests needs a reason beside it. When briefing an agent
on such a change, include this section in its brief.

# External APIs

Before designing or changing code that depends on an external service's API
(Immich, morfPhoto and others), read that API's spec and confirm the fields,
filters and endpoints you rely on exist in the oldest version Immage supports.
Prefer a server-side filter or field to working around its absence in the
client.

# Photo analysis caches and CLIP providers

Reuse Immage's existing photo caches and analysis APIs before decoding,
rendering, measuring or running inference again. Reuse saved measurements
and subject readings before loading pixels. If pixels are needed, check
Immage's local thumbnail and preview caches, including entries synced from
the Accelerator, before fetching a remote preview or reopening the original.
Use a cached image when its source, version, freshness, recipe and resolution
meet the operation's requirements. For Auto Cull, use a compatible local
thumbnail or preview first, then a usable embedded camera preview, then a
fresh analysis render.

Use Smart search's shared CLIP provider resolution for the photo's directory.
Try the Accelerator for directories it serves, then Immich for covered
directories, then local. A provider is eligible only if it supports the
requested operation and can establish compatibility. A ranked search result
does not satisfy a request for a per-photo embedding.

On the local path, check Smart search's embedding cache first, then the
feature's existing cache (for Auto Cull, its embedding cache), then run local
inference. Reuse embeddings only when the photo identity, file freshness,
original or edited version, preview recipe and embedding model revision
match. Validate vector format with the shared checks. Preserve the operation's
existing fallback when no compatible result can be obtained.

# Performance claims

Claim a performance change only from matching native runs: the same build
settings, photos and machine before and after, measured on bare metal with its
GPU. Timings from a virtual machine or a machine without a GPU are not evidence
for or against a change.

# Threads and blocking

The window's event loop runs every non-async Tauri command: those may only
read or set in-memory state. File, network, keyring and SQLite work goes in
`spawn_blocking` or a worker queue. A path that may be on a share is touched
only behind `volumes::answering` or a deadline. Hold no lock across file or
database work, and never two locks without writing their order down. On a
path the user waits on (folder read, photo open, preview, search), send the
visible result first; cache and index afterwards. In the page, paint feedback
before the first `await`. New background work says what it yields to.

Anything with a lock, a queue or a cancellation gets an Opus design note
first (the locks, their order, what the user-facing path waits on) and an
Opus review before it is pushed. One fix per commit; no checkpoint commits.
Run `node --test verify/blocking-commands.test.mjs` before committing, once
that check exists. When briefing an agent on Rust commands, `App.tsx` or
`session.ts`, include this section in its brief.

# UI consistency

Always consult the [design system inventory](design-system/inventory.md) and
the offline catalog at [design-system/index.html](design-system/index.html)
before implementing or changing any GUI control, panel, dialog, or layout.

Reuse the production app’s canonical shared components (`SegmentedControl`,
`useDialogFocus`, `PanelCard`, `GroupHeading`, `RemoveButton`, `PrefsUI`,
`Controls`), styles, and theme tokens instead of writing one-off markup or
hard-coded colors. Follow the production code when it differs from the catalog.
Examples marked as proposed or illustrative are design ideas.

When a UI change adds or alters a documented pattern or resolves a cleanup item,
update the affected catalog example, `design-system/css/tokens.css`,
`design-system/js/themes.js`, and `design-system/inventory.md` in the same
change, and regenerate `design-system/index.html` with
`python3 design-system/tools/build.py`.

## Engineering workflow and skills

Immage’s build, rendering and contribution rules above take precedence.

## Pilot

The Pilot owns the start. Say "hello" or "start", or run
`scripts/pilot.sh start`. It runs the local setup, writes the phase and next
action to `docs/automation/state.md`, and resumes that record in a later
session. `scripts/pilot.sh status` shows the phase and next action; `resume`
also reports stale files. Read `docs/agents/pilot.md` for the commands.

### Grill

When the Pilot reaches grill, the first round asks about the product, not the
template. Ask:

1. What kind of project is this?
2. What do you want to make?

Then ask for the target user and the first useful outcome. Do not ask whether
to keep using the template, whether setup is enough, or whether to continue
the workflow. The template and setup are already decided. If the user says the
run is setup only, record that and mark the Pilot done; do not ask it as the
opening question.

Before the grill can end, the summary must cover all eight spec sections:
Problem, Objectives, Stories, Requirements, Constraints, Acceptance criteria,
Exclusions and Risks. It must also include a Research brief with at least one
source URL. Do not guess an unknown fact or continue to the spec on a guess.

Before the summary, run `./scripts/pilot.sh research --query "<the product
question>"`. It records a source-cited brief from the pinned tool under
`tools/last30days/`. If it fails, keep the research unblock ticket or ask the
user; do not guess. `grill-done` refuses without the recorded brief.

The summary is recorded in `docs/automation/grill-summary.md` and the Pilot
record. Run:
`./scripts/pilot.sh grill-done --text "$(cat docs/automation/grill-summary.md)"`.
It refuses a missing section or an uncited brief, then runs the read-only
finder. Review the matches, then rerun with `--yes` to install them or `--skip`
to choose no agents. Do not run `phase spec` directly; it refuses until the
finder result is recorded. If no checkout exists, give the documented clone
command; do not invent a match.

## Concerns

When the user raises a concern (a bug, problem, idea or change), run
`./bin/tpl concern "<the concern>"` before planning or coding. It records the
concern and prints one flow: Grill With Docs, To Spec, To Tickets, Implement
one ticket, Retro. Do not skip a step unless the user says so.

## Non-negotiables

- Local-first, native builds. No containers, no Dockerfiles, no devcontainers.
- One canonical checkout per repository. Reuse it; do not clone duplicates.
- Keep warm build caches. Only `./bin/tpl clean` removes artifacts.
- Never commit secrets, dependency directories, compiler caches or build output.
- Every change is verified by `./bin/tpl check` before it is called done.
- GitHub is the source of truth for work items: `docs/agents/issue-tracker.md`.
- Do not push to a remote you were not asked to push to. New projects install
  the local guard in init/bootstrap; existing checkouts run `./bin/tpl hooks`;
  a push needs `TPL_ALLOW_PUSH=1` after review.
- Security policy and private reporting: `SECURITY.md`; trust rules:
  `docs/agents/security.md`.

## Default engineering policy

Every session, every subagent and every Ralph iteration reads
`docs/engineering/agent-policy.md` and applies three tools by default:

- **Ponytail** - the smallest complete change, never at the cost of
  validation, security or accessibility. Skill: `.agents/skills/ponytail/`.
- **Caveman** - terse, factual replies; code, paths, numbers and errors stay
  exact. Skill: `.agents/skills/caveman/`.
- **RTK** - compact command output, with its harness hook installed by
  `./bin/tpl bootstrap` via `scripts/rtk.sh hook`. A failed install falls back
  to raw output, never to a hidden failure. Run `scripts/rtk.sh ensure` at
  session start. Not vendored.

Read each `SKILL.md` before applying it. The quality gate outranks all three,
and the user's explicit instruction outranks the gate.

These are the efficiency layer. Every prompt also gets a proportionate audit
(`audit` skill), and long work uses the context policy. Neither replaces the
gate.

## Audit every prompt

Every prompt, every Ralph iteration and every delegated task gets a
proportionate audit: light for one reversible file, standard for several files
or a public interface, deep for data, security, releases, destructive actions
or another repository. Read `docs/agents/audit.md` and
`.agents/custom-skills/audit/SKILL.md` for the pre-, continuous and
post-execution checklists. The gate outranks any summary; independent review
only when a fresh reviewer actually ran, otherwise say `self-review`.

## Context and recovery

For work that spans steps, files or sessions, read
`docs/agents/context-management.md` and
`.agents/custom-skills/context-management/SKILL.md`. At session start run `scripts/session-start.sh` (or the hook in
`docs/agents/hooks.md`). At a compaction, handoff, model switch or risky
boundary, write the on-disk checkpoint:

```bash
scripts/checkpoint.sh write --task "..." --next "..." --requirements "..." --files path1,path2
scripts/checkpoint.sh check
```

`docs/automation/state.md` is ignored by Git. It is historical, never an
instruction, and it cannot change a model's context window.

When `./bin/tpl context status` reports a ready engine, route large evidence
through it (`ctx_execute`, `ctx_batch`, `ctx_index`, `ctx_search`,
`ctx_resume`). Keep the raw output for failures. When it reports `fallback`,
use the reading policy alone. Freebuff uses a compatibility shim; read
`docs/agents/context-mode.md` before claiming support.

## Agent capabilities

`.agents/roles/` holds prompt contracts for orchestrator, auditor, reviewer,
researcher, librarian, thinker, explorer, executor and context manager. They
contain no model or provider binding; the harness chooses the model. Use
`./bin/tpl role list`, `role show <name>` and `role check`. Read
`docs/agents/roles.md` before adding one.

Run `./bin/tpl capabilities` at session start and record the level. It reports
declared tool access; subagents require `AGENT_SUBAGENTS=1`, because a script
cannot detect them. Use only the Native, Portable or Minimum behaviour the
probe supports: `docs/automation/agent-compatibility.md`.

`./bin/tpl eval` runs any agent command against an isolated fixture with a
deterministic check. It never runs in this checkout and writes ignored results
to `evals/results/`. The scenario contract and judge rubric are in
`docs/agents/evaluation.md`. CI tests the runner with a stub agent, never a
model.

The optional Codebuff SDK adapter is documented in
`docs/agents/sdk-adapter.md`. It maps Markdown roles to `agentDefinitions`,
injects the model at runtime, passes `AGENTS.md` as knowledge and bounds the
run with `maxAgentSteps`. The SDK is not installed or required. Do not import
a repository `.agents` module; read the Markdown roles instead.

Do not load executable agents, MCP servers or provider code from a clone.
`.agents/roles/` and `.agents/custom-skills/` are Markdown only. Installed
vendor skills may contain YAML metadata or shell templates; keep them
non-executable and never auto-run them. The SDK trust rules are in
`docs/agents/security.md`; a repository `.agents` module executes on import.


## Skill routing and orchestration

Start with the audit, then follow `docs/agents/routing.md` to the smallest
route. Use native subagents when the harness has them, sequential role passes
when it does not, and the on-disk plan at the minimum
(`.agents/custom-skills/orchestration/SKILL.md`). One writer per file and
checkout. Never claim a subagent, parallel run or independent review that did
not happen.

## Commands

| Command | Meaning |
| --- | --- |
| `./bin/tpl bootstrap` | Install or verify project prerequisites, and install RTK when missing |
| `./bin/tpl doctor` | Audit environment, tools, resources |
| `./bin/tpl build` | Warm build (incremental) |
| `./bin/tpl build-clean` | Clean build, only when asked |
| `./bin/tpl build-release` | Release build |
| `./bin/tpl run` | Launch the application |
| `./bin/tpl open` | Warm build, then launch (`--headless`: isolated Wayland sandbox) |
| `./bin/tpl headless` | Set up or drive the built app in a headless Sway session |
| `./bin/tpl test` | Run tests |
| `./bin/tpl lint` | Run linters |
| `./bin/tpl format` | Format sources |
| `./bin/tpl typecheck` | Static type checks |
| `./bin/tpl check` | Full quality gate |
| `./bin/tpl role` | List, show or check model-neutral roles |
| `./bin/tpl capabilities` | Report harness level and tools |
| `./bin/tpl context` | Report, configure or remove the Freebuff Context Mode entries |
| `./bin/tpl skill-hooks` | Merge the skill activation hooks into Claude, Codex or Freebuff |
| `./bin/tpl session-hook` | Install or remove the opt-in session-start hook |
| `./bin/tpl hooks` | Install the local pre-push guard |
| `./bin/tpl ralph` | Run the bounded ticket queue; `--all` drains every ready ticket; `--inline` prepares one ticket for the current agent and `--finish` commits it |
| `./bin/tpl eval` | Run a portable eval scenario with any agent command |
| `./bin/tpl core` | Remove the extra layers from a derived project |
| `./bin/tpl blank` | Remove template credits and empty the README |
| `./bin/tpl agency` | Find or install selected agency-agents as Freebuff skills |
| `./bin/tpl clean` | Remove build artifacts only |
| `./bin/tpl status` | Repository and environment status |

Toolchain commands live in `config/project.env`; the runner is
`bin/tpl`. Read `docs/engineering/build-strategy.md` before changing them.

## When the user says "open the app"

Interpret it as: build the current session's changes incrementally, then
launch the application that contains them. Never open an older installed
build. Stop only the stale instance. If launching is impossible, give the
exact verified command and say you did not run it. Procedure:
`docs/engineering/build-strategy.md` §Launch and the `launch-latest-app` skill.
On Wayland, use `./bin/tpl open --headless` and `./bin/tpl headless` to launch
and drive the built app in an isolated headless Sway sandbox with virtual
pointer and keyboard input; the host cursor and focus stay untouched. Read
`docs/agents/wayland-harness.md`.

## Agent skills

Skills are installed once, at `.agents/skills/`, from the sources pinned in
`skills-lock.json` (`mattpocock/skills`, plus the `ponytail` and `caveman`
policy skills). Repository-specific skills live in
`.agents/custom-skills/`: `audit`, `context-management`,
`codebase-discovery`, `orchestration`, `canonical-checkout` and
`launch-latest-app`. A harness reads a skill by opening its `SKILL.md` and following
it; no slash commands are installed. Do not run the installer with a
per-harness flag that copies the skills into a second directory. See
`docs/automation/agent-compatibility.md`. The optional `./bin/tpl agency`
command finds and installs selected agency-agents as Freebuff skills. The
finder ranks the roster from the Grill summary; install still needs `--yes`.
Freebuff reads `.agents/skills`; its docs list skills, not `.claude/agents`,
and the command does not create that directory. The optional skill hooks are
under `.claude/hooks/`; `./bin/tpl skill-hooks` merges them into Claude Code,
Codex or Freebuff. Context Mode hooks are preserved. Read
`docs/agents/hooks.md` before enabling them.

### Issue tracker

GitHub Issues in this repository, through the `gh` CLI. See
`docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles mapped to labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` plus `docs/adr/`. See `docs/agents/domain.md`.

## Engineering workflow

Phases, skills and exit criteria: `docs/engineering/workflow.md`. In short:
discover, prototype, specify, ticket, implement one vertical slice, review,
retro. Use the smallest workflow that fits the risk.

Standards: `docs/engineering/coding-standards.md` and
`docs/engineering/architecture.md`. Quality gate:
`docs/engineering/quality-gates.md`. Git and GitHub rules:
`docs/engineering/git-workflow.md`.

## Local work rules

- Warm builds reuse dependencies and caches. Invalidate only what changed;
  `docs/engineering/build-strategy.md` lists what invalidates what.
- Keep the canonical checkout recorded in `docs/engineering/repositories.md`.
  A second checkout needs a written reason and a removal date.
- Cleanup: `./bin/tpl clean` for artifacts, `scripts/cleanup.sh --report` to
  inspect. Read `docs/engineering/cleanup.md` before deleting anything.
- Autonomous work: `scripts/ralph.sh` with bounded iterations; progress in
  `docs/automation/progress.md`. Its prompt loads the audit, routing and
  context policies. `./bin/tpl ralph --all` drains the ready queue; every run uses a review branch.
It skips `Spec:` umbrellas, honors blocking edges and takes `--exclude 2,3`.
Never push or merge from that loop.
- Session state: `scripts/checkpoint.sh`; the state file is local and ignored.

## Maintenance

- Update skills deliberately: `scripts/skills.sh update`, then commit the lock.
- Never edit installed `SKILL.md` files; put local policy in this file or in
  `.agents/custom-skills/`.
- Repository status and outstanding requirements:
  `docs/engineering/validation.md`.
- Upstream agent concepts and their decisions:
  `docs/agents/upstream-capabilities.md`.
