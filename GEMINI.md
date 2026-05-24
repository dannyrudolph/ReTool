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

# Architecture

## Testing Pipeline

### Frameworks

- **Unit/integration tests**: Vitest — native ESM, fast, shares Vite's transform pipeline. Default for any Vite-based project (React + Vite, Nuxt, SvelteKit, Astro). Also works standalone for non-Vite TypeScript projects.
- **E2E tests**: Playwright — fast, multi-browser, good CI performance, free parallelism.
- **Coverage**: monocart — `vitest-monocart-coverage` for unit tests, `monocart-reporter` for Playwright. Both produce raw V8 coverage data that can be merged.

When to deviate:
- Next.js — use Jest if Vitest isn't officially supported yet.
- React Native — use Jest (deeply integrated).
- Pure Node libraries with no DOM — `node:test` is a viable zero-dependency alternative.

### Coverage Architecture

Collect coverage separately, then merge:

```
vitest (unit)                    playwright (E2E)
    │                                │
    ▼                                ▼
coverage/unit/raw/               coverage/e2e/raw/
    │                                │
    └──────────┬─────────────────────┘
               ▼
    scripts/merge-coverage.mjs
    (monocart-coverage-reports)
               │
               ▼
    coverage/merged/
    ├── v8 report
    ├── console-details
    └── lcov
```

- Unit test coverage scopes to pure logic directories (e.g. `src/lib/`, `src/data/`). Exclude test files.
- E2E coverage collected via a Playwright fixture, gated behind `E2E_COVERAGE` env var so normal runs stay fast.
- Merge script combines raw V8 data, resolves sourcemap paths, filters to source files only.

See `TESTING-PIPELINE.md` for the full implementation guide with ready-to-copy config files, scripts, and CI workflow.
# Testing Pipeline

How to set up a full testing pipeline with unit tests, E2E tests, and merged coverage.
This guide gives you every config file and script needed to go from zero to a working
CI pipeline that reports combined coverage.

## Overview

The pipeline uses three tools from one family (monocart) so coverage stays in the same
format (raw V8) from collection through merging — no format conversion, no data loss.

- **Unit tests**: Vitest with `vitest-monocart-coverage` (custom coverage provider)
- **E2E tests**: Playwright with `monocart-reporter` (collects browser V8 coverage)
- **Merge**: `monocart-coverage-reports` combines raw V8 data from both into one report

```
vitest (unit)                    playwright (E2E)
    │                                │
    ▼                                ▼
coverage/unit/raw/               coverage/e2e/raw/
    │                                │
    └──────────┬─────────────────────┘
               ▼
    scripts/merge-coverage.mjs
    (monocart-coverage-reports)
               │
               ▼
    coverage/merged/
    ├── v8 report
    ├── console-details
    └── lcov
```

## Packages

```bash
npm install -D vitest vitest-monocart-coverage monocart-reporter monocart-coverage-reports @playwright/test
npx playwright install chromium
```

## Step 1: Unit test coverage (Vitest)

Create `vitest.config.ts` at the project root:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',           // or 'happy-dom' for lighter weight
    setupFiles: ['./src/test-setup.ts'],
    exclude: ['e2e/**', 'node_modules/**'],
    coverage: {
      provider: 'custom',
      customProviderModule: 'vitest-monocart-coverage',
      // Scope to production source files only
      include: ['src/lib/**', 'src/data/**'],
      exclude: ['src/**/__tests__/**', 'src/**/*.test.*'],
      reportsDirectory: './coverage/unit',
    },
  },
});
```

Key decisions:

- **`provider: 'custom'` + `customProviderModule: 'vitest-monocart-coverage'`** — this
  produces raw V8 coverage data instead of Istanbul JSON. Raw V8 is what monocart's merge
  tool expects, so using the same format everywhere avoids a conversion step.
- **`include`** — scope to directories containing production logic. Adjust to match your
  project structure (e.g. add `src/store/**` if you have a store layer).
- **`exclude`** — keep test files out of coverage reports. They'd inflate numbers without
  telling you anything useful.
- **`reportsDirectory: './coverage/unit'`** — separates unit coverage from E2E coverage
  so the merge script can find each one independently.

## Step 2: E2E coverage (Playwright)

### Playwright config

Create `playwright.config.ts` at the project root:

```ts
import { defineConfig } from '@playwright/test';

const collectCoverage = !!process.env.E2E_COVERAGE;

const reporters: any[] = [['list']];
if (collectCoverage) {
  reporters.push(['monocart-reporter', {
    name: 'E2E Coverage Report',
    outputFile: './coverage/e2e/report.html',
    coverage: {
      outputDir: './coverage/e2e',
      reports: [
        ['v8'],
        ['console-details'],
        ['raw'],               // raw V8 data — required for merging
      ],
      entryFilter: (entry: { url: string }) => {
        // Only collect coverage for your source files
        return entry.url.includes('/src/') &&
          !entry.url.includes('node_modules') &&
          !entry.url.includes('.vite');
      },
    },
  }]);
}

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  use: {
    baseURL: 'http://localhost:5173',  // match your dev server port
    headless: true,
  },
  webServer: {
    command: 'npx vite --port 5173',
    port: 5173,
    reuseExistingServer: false,        // fresh server per test run
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
  ],
  reporter: reporters,
});
```

Key decisions:

- **`E2E_COVERAGE` gate** — coverage collection adds overhead (V8 profiler running in
  the browser). Gating it behind an env var keeps normal `playwright test` runs fast.
  CI sets the env var; local dev doesn't unless you want it.
- **`entryFilter`** — without this, coverage includes every JS file the browser loads
  (framework internals, vendor bundles, Vite client). The filter scopes to `/src/` files
  only.
- **`['raw']` reporter** — this writes the raw V8 coverage data that the merge script
  reads. Without it, you get reports but no mergeable data.
- **`reuseExistingServer: false`** — ensures a clean server for each run. In CI this
  prevents stale state; locally you can set it to `!process.env.CI` if you prefer reusing
  your dev server.

### Coverage fixture

Create `e2e/coverage-fixture.ts`:

```ts
import { test as base, expect } from '@playwright/test';
import { addCoverageReport } from 'monocart-reporter';

const COLLECT_COVERAGE = !!process.env.E2E_COVERAGE;

const test = base.extend({
  autoTestFixture: [async ({ page }, use) => {
    if (COLLECT_COVERAGE) {
      await page.coverage.startJSCoverage({ resetOnNavigation: false });
    }

    await use('autoTestFixture');

    if (COLLECT_COVERAGE) {
      const coverage = await page.coverage.stopJSCoverage();
      await addCoverageReport(coverage, test.info());
    }
  }, {
    scope: 'test',
    auto: true,
  }],
});

export { test, expect };
```

This fixture wraps every test with V8 coverage collection. The `auto: true` means it
runs automatically — you don't need to opt in per-test.

### Using the fixture in test files

Import `test` and `expect` from the fixture instead of from `@playwright/test`:

```ts
// e2e/calculator.spec.ts
import { test, expect } from './coverage-fixture';

test('computes cycle length', async ({ page }) => {
  await page.goto('/');
  // ...
});
```

The fixture is a drop-in replacement. When `E2E_COVERAGE` is not set, it behaves
identically to the standard `@playwright/test` exports.

## Step 3: Merge script

Create `scripts/merge-coverage.mjs`:

```mjs
import fs from 'fs';
import path from 'path';
import { CoverageReport } from 'monocart-coverage-reports';

const projectRoot = process.cwd();
const inputDir = [];

const e2eRawDir = path.resolve(projectRoot, 'coverage/e2e/raw');
if (fs.existsSync(e2eRawDir)) {
  console.log('Found E2E coverage at:', e2eRawDir);
  inputDir.push(e2eRawDir);
}

const unitRawDir = path.resolve(projectRoot, 'coverage/unit/raw');
if (fs.existsSync(unitRawDir)) {
  console.log('Found unit coverage at:', unitRawDir);
  inputDir.push(unitRawDir);
}

if (inputDir.length === 0) {
  console.error('No coverage data found to merge.');
  process.exit(1);
}

const coverageReport = new CoverageReport({
  name: 'Merged Coverage Report',
  inputDir,
  outputDir: './coverage/merged',
  cleanCache: true,
  reports: [
    ['v8'],
    ['console-details'],
    ['lcov'],
  ],
  sourceFilter: (sourcePath) => {
    // Exclude test files and dependencies from the merged report
    if (sourcePath.includes('__tests__/')) return false;
    if (sourcePath.includes('.test.')) return false;
    if (sourcePath.includes('test-setup')) return false;
    if (sourcePath.includes('node_modules')) return false;
    return sourcePath.startsWith('src/') && sourcePath.match(/\.(ts|tsx)$/);
  },
  sourcePath: (filePath, info) => {
    // Vite sourcemaps sometimes use bare filenames ("calculations.ts") instead
    // of full paths ("src/lib/calculations.ts"). This resolves them using the
    // dist entry URL that monocart provides in the info object.
    const distFile = info?.distFile || '';
    if (distFile.includes('/src/') && !filePath.includes('/')) {
      const urlPath = distFile
        .replace(/^localhost-\d+\//, '')
        .replace(/^https?:\/\/[^/]+\//, '');
      const dir = path.dirname(urlPath);
      return path.join(dir, filePath);
    }
    // Strip localhost prefix from non-sourcemapped entries
    return filePath.replace(/^localhost-\d+\//, '');
  },
});

await coverageReport.generate();
```

Key decisions:

- **Both inputs are optional** — the script works with unit-only, E2E-only, or both.
  It only fails if *neither* exists. This lets you add E2E coverage incrementally without
  breaking the merge step.
- **`sourceFilter`** — keeps test files and node_modules out of the merged report. Adjust
  the `sourcePath.startsWith('src/')` check if your source lives elsewhere.
- **`sourcePath`** — handles a Vite-specific quirk where sourcemaps reference files by
  bare name instead of full path. Without this, monocart can't match E2E coverage entries
  to unit coverage entries for the same file, and you get duplicates in the report. If
  your project uses a different bundler (Next.js/webpack), you may not need this handler —
  try without it first and add it if you see bare filenames in the report.

## Step 4: npm scripts

Add these to `package.json`:

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "test:e2e": "playwright test",
    "test:e2e:coverage": "E2E_COVERAGE=1 playwright test",
    "coverage:merge": "node scripts/merge-coverage.mjs",
    "coverage:full": "npm run test:coverage && npm run test:e2e:coverage && npm run coverage:merge"
  }
}
```

- `test` — fast, no coverage, for local development
- `test:watch` — re-runs on file changes
- `test:coverage` — unit tests with V8 coverage collection
- `test:e2e` — E2E tests, no coverage overhead
- `test:e2e:coverage` — E2E tests with browser V8 coverage
- `coverage:merge` — combine unit + E2E raw data into one report
- `coverage:full` — run everything end-to-end (unit → E2E → merge)

## Step 5: GitHub Actions CI

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    name: Type Check, Unit Tests, E2E Tests
    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Audit dependencies
        run: npm audit --audit-level=moderate

      - name: Type check
        run: npx tsc -b

      - name: Unit tests with coverage
        run: npm run test:coverage

      - name: Install Playwright browsers
        run: npx playwright install chromium --with-deps

      - name: E2E tests with coverage
        run: npm run test:e2e:coverage

      - name: Merge coverage reports
        if: always()
        run: |
          npm run coverage:merge 2>&1 | tee /tmp/coverage-merge.log
          echo "## Combined Coverage (Unit + E2E)" >> $GITHUB_STEP_SUMMARY
          echo '```' >> $GITHUB_STEP_SUMMARY
          grep -E '^\s*(┌|│|├|└)' /tmp/coverage-merge.log >> $GITHUB_STEP_SUMMARY || true
          echo '```' >> $GITHUB_STEP_SUMMARY

      - name: Upload unit coverage
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: unit-coverage
          path: coverage/unit/
          retention-days: 14

      - name: Upload merged coverage
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: merged-coverage
          path: coverage/merged/
          retention-days: 14

      - name: Upload E2E test results
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: e2e-results
          path: test-results/
          retention-days: 14
```

The `grep -E '^\s*(┌|│|├|└)'` line extracts the box-drawing table from monocart's
console-details output and posts it to the GitHub Actions job summary. This gives you a
coverage table visible directly in the PR without downloading artifacts.

The `if: always()` on the merge and upload steps ensures coverage data is preserved even
when a test fails — you still want to see what was covered up to the failure point.

## Step 6: .gitignore additions

Add to `.gitignore`:

```
coverage/
test-results/
playwright-report/
```

## Scaling up

The single-job CI workflow above is the right starting point. As a project grows, here
are patterns to adopt when they become necessary:

### Parallel CI jobs

When E2E tests take more than a few minutes, split the workflow into parallel jobs so
unit tests and E2E tests run simultaneously. The merge step becomes a third job that
downloads artifacts from both:

```yaml
jobs:
  check:
    # type check + unit tests with coverage
    # uploads coverage/unit/ as artifact

  e2e:
    # install playwright, run E2E with coverage
    # uploads coverage/e2e/ as artifact

  coverage:
    needs: [check, e2e]
    if: always() && needs.check.result == 'success'
    # downloads both artifacts, runs coverage:merge
    # graceful fallback: if E2E failed, merge unit-only
```

The `if: always() && needs.check.result == 'success'` condition means coverage merging
runs even if E2E fails (you still get unit coverage), but skips entirely if unit tests
failed (no point merging garbage).

### Concurrency groups

For repos with frequent pushes, cancel redundant CI runs:

```yaml
concurrency:
  group: ci-${{ github.head_ref || github.ref_name }}
  cancel-in-progress: true
```

### Auth setup for apps with login flows

If your E2E tests need an authenticated session, use Playwright's setup project pattern:

```ts
// playwright.config.ts
projects: [
  {
    name: 'setup',
    testMatch: /auth\.setup\.ts/,
  },
  {
    name: 'chromium',
    use: { browserName: 'chromium' },
    dependencies: ['setup'],
  },
],
```

The setup project runs first, authenticates, and saves the session state. All other
projects reuse it.

### Next.js / webpack projects

The coverage fixture and merge script work the same way. Two differences:

1. **`entryFilter`** in playwright.config.ts — filter on `/_next/` instead of `/src/`:
   ```ts
   entryFilter: (entry) => {
     return entry.url.includes('/_next/') &&
       !entry.url.includes('node_modules') &&
       !entry.url.includes('webpack');
   },
   ```

2. **`sourcePath`** in merge-coverage.mjs — you likely don't need the Vite-specific
   bare-filename handler. Try without it first. If you see bare filenames in the report,
   adapt the handler to strip the `/_next/` prefix instead of `localhost-NNNN/`.
