# Project Guidelines

## First Run: Check That Skills Are In the Right Place

The first time you read this file in a fresh project, scan the repository root for
skills and commands sitting in folders that don't match this tool. The kit ships the
same skills in six different layouts so every AI tool can find them:

- `.claude/skills/<name>/SKILL.md` — Claude Code
- `.agents/skills/<name>/SKILL.md` — OpenAI Codex
- `.gemini/commands/<name>.toml` — Gemini CLI
- `.cursor/commands/<name>.md` — Cursor
- `.windsurf/workflows/<name>.md` — Windsurf
- `.github/prompts/<name>.prompt.md` — GitHub Copilot

If your tool can't see the skills (e.g. the user asks "what skills do I have?" and you
find nothing in the folder your tool reads from), look in the other five folders, tell
the user what you found, and offer to move or copy the files into the right location
for their tool. Don't silently ignore skills that are sitting in the wrong folder — the
user almost certainly wants them available.

## Code Structure

- One concept per file, named after the concept.
- Each file should be understandable without reading more than its direct imports.
- 250–500 lines per file is a soft target — bias toward the low end, but more is acceptable when the file genuinely has one responsibility that needs the space. A file pushing past 500 is a signal to look for a split, not a hard rule.
- One clear responsibility per function. If you can't name what a function does in one sentence, split it.
- Predictable, named exports. No hidden global state. No clever metaprogramming.
- Explicit return types on public functions.
- Use discriminated unions over boolean flags when a value can be in one of several states.

## Duplication

- Two identical blocks is usually fine. Three is borderline — extract if non-trivial. Four or more: extract.
- Centralize shared constants, regexes, magic strings, and repeated parsing patterns.
- Three similar lines of code is better than a premature abstraction. Don't extract a helper for one caller.

## Testing

- Testing is critical. High coverage is desirable — but only when the tests are meaningful. Adding idiomatic tests just to raise a coverage number is not valuable. Every test should verify real functionality and have a specific bug it would catch.
- Test behavior, not implementation. Test names should describe what the system does, not what the code calls.
- Both unit tests and end-to-end tests are valuable. Unit tests verify individual logic; E2E tests verify that the pieces work together. Aim for both, and combine coverage measurements across test types when possible.
- Cover sizes 0, 1, 2, and N for any function that takes a collection.
- Round-trip test any encode/decode, save/load, or serialize/parse pair.
- Use real assertions (`expect(result).toEqual(...)`) not existence checks (`expect(result).toBeDefined()`).
- No snapshot tests for computed values — snapshots are for rendered output only.
- Don't mock everything. Mock at architectural seams (storage, network, time), not at every function boundary.
- Some files are correctly untested: bootstrap files, type-only files, pure-presentation components with no logic, unreachable type guards.

## Git Hygiene

- Commit early and often. A commit after every meaningful change gives you a rollback point. Don't work for hours without committing.
- Write short commit messages that say *what changed and why*, not just "update" or "fix."
- Push to GitHub regularly — at minimum after every working session. Local commits that never get pushed aren't backed up.
- Work on `main` for solo projects. Branches are useful when collaborating, but for a single developer they add complexity without benefit.

## Dependencies

- Prefer well-maintained packages with active communities. Check that a package has recent releases, a reasonable number of weekly downloads, and isn't archived or abandoned.
- Fewer dependencies is better. Don't install a package for something you can write in a few lines.
- Run `npm audit` after adding or updating packages. Fix any vulnerabilities before committing. `npm audit` should pass clean — treat security warnings as build failures.
- Pin major versions in `package.json` to avoid surprise breaking changes from upstream updates.
- Review what a package actually does before installing it. LLMs will sometimes suggest obscure or unmaintained packages when a well-known alternative exists.

## Refactoring

- Refactoring untested code is high-risk. Establish reasonable test coverage before significant refactors.
- Refactoring means same behavior, better shape. Existing tests must still pass without modification.
- Test continuously during refactoring — run the suite after each change, not just at the end.
- No speculative future-proofing. Don't build abstractions for requirements that don't exist yet.
- No backwards-compatibility shims. If something is unused, delete it completely.

## Coverage Setup

- **Start simple**: use Vitest's built-in coverage (`vitest run --coverage`) from day one. This is enough to get started and see which code is tested.
- **Add E2E coverage later**: once the project has Playwright E2E tests, add coverage collection with `monocart-reporter` and a coverage fixture gated behind an `E2E_COVERAGE` environment variable.
- **Then merge**: use `monocart-coverage-reports` to combine unit and E2E raw V8 data into a single report. Organize output by type: `coverage/unit/`, `coverage/e2e/`, `coverage/merged/`. See `TESTING-PIPELINE.md` for the full implementation guide.
- Core business logic (calculations, data transformations) should aim for near-100% coverage. UI components and framework glue can be lower.
- Don't enforce hard coverage thresholds that fail the build — they incentivize gaming the number. Use coverage as a guide, not a gate.

## CI / Automation

- Set up a GitHub Actions pipeline early. Tests should run automatically on every push and on pull requests to main.
- A test suite that only runs locally is a test suite that gets skipped.
- Recommended CI pipeline order: install → `npm audit` → type check → unit tests with coverage → install Playwright browsers → E2E tests with coverage → merge coverage reports → upload artifacts.
- `npm audit` should run early in the pipeline. If it finds vulnerabilities, the build should fail before running tests.
- Upload coverage reports and build artifacts with a reasonable retention (14 days).
- Post the merged coverage summary to the GitHub Actions job summary so it's visible without downloading artifacts.
- See `TESTING-PIPELINE.md` for a complete, ready-to-copy CI workflow.

## Language and Type Safety

- Statically typed languages are strongly recommended. Type systems catch entire categories of bugs before tests even run, and they make LLM-assisted coding significantly more effective — the AI can reason about types, catch mismatches, and generate correct code more reliably.
- TypeScript is preferred over JavaScript. If using Python, use type hints throughout.
- For web applications, React with TypeScript is the recommended frontend framework. It has the largest ecosystem, the most LLM training data, and the broadest community support — which means AI coding tools generate more accurate React code than for any other framework.

## Verification

- After any significant change, run the test suite and report the results. Don't wait to be asked.
- If tests fail, fix them before moving on to new work.
- When adding a new feature, write tests for it in the same session — not as a follow-up.
- After installing or updating packages, run `npm audit` and report the result.
- If the project has a build step, run it after changes to confirm nothing is broken. Type errors and lint failures often surface in the build even when tests pass.

## Code Quality

- Good code quality requires both static analysis and test coverage. Neither alone is sufficient. Linters catch structural issues; tests catch behavioral ones. Use both.
- Prefer explicit code over compact code. Avoid nested ternaries and clever one-liners that sacrifice readability.
- Dead code should be deleted, not commented out.
- Don't add error handling for scenarios that can't happen. Only validate at system boundaries (user input, external APIs).
