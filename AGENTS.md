# Repository Agent Instructions

## 1. Orientation, Goal Lock & Lane Rules
- **Project**: `max-subtitles` (Chrome Manifest V3 dual-subtitle extension for Max) | **Verify**: `./check.sh && npm run build && npm run verify:release && design-gate check .` before done or `HANDOFF.md`.
- **CLAUDE.md**: If `CLAUDE.md` exists, put `@AGENTS.md` on line 1 so Claude Code does not shadow `AGENTS.md`.
- **Lazy Rules**: Put lane rules in `.agents/rules/*.md` (YAML `trigger: always_on|model_decision|glob|manual`), not here.
- **Goal Lock (`NS-3`)**: In hookless harnesses, pin `Purpose / Non-Goals / Done Signal` once on multi-turn work.

## 2. Code-Overrides-Docs Precedence
- Live source files, `git status`, `git diff`, and commits **always** override prose in `AGENTS.md`/`HANDOFF.md`.

## 3. State & Memory Ownership
- `DESIGN.md`: 5-layer brand/UI trunk | `HANDOFF.md`: ephemeral transfer (clear on merge) | `onedragon/state/LEDGER.md`: `<=3.5 KB` SHA heads (CWS/GitHub publish requires explicit interactive owner chat `APPROVE`) | `book-brain`: `<=3` calls | Harness auto-memory: off on creative lanes.

## 4. Turn-1 Resume, Freshness & Security
- Read `HANDOFF.md` on Turn 1 (`STATUS: IDLE` -> orient from live repo; otherwise verify `Branch`/`Base Commit` vs `git log`). Clear to `STATUS: IDLE` on completion/merge.
- Never store keys, tokens, PII, raw logs, or untrusted scrapes in `AGENTS.md`, `.agents/rules/`, or `HANDOFF.md`.
- **Why-Comments:** Add brief `# why:` / `// why:` comments on non-inferable invariants and fail-closed guards so refactors do not strip them.
