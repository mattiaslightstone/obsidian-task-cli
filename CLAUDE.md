# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This repo has two parts:

1. **`obsidian-tasks/`** — The upstream Obsidian Tasks plugin (submodule/vendored). Not modified.
2. **`src/`** — A standalone CLI tool (`tasks-cli`) that reuses the obsidian-tasks query engine to query an Obsidian vault from the filesystem.

The CLI imports directly from `obsidian-tasks/src/` via TypeScript path aliases. A shim module (`src/obsidian-shim.ts`) replaces the `obsidian` npm package with stub types and minimal runtime implementations.

## CLI Commands (repo root)

```bash
npm install                              # Install dependencies
npx tsx src/cli.ts <vault> <query>       # Run a query
npx tsx src/cli.ts <vault> --json <query> # JSON output
npx tsx src/cli.ts <vault> --query-file <file> # Query from file
printf 'not done\ndue before tomorrow' | npx tsx src/cli.ts <vault> # Stdin
```

## Obsidian-Tasks Commands (obsidian-tasks/)

```bash
yarn                    # Install dependencies
yarn dev                # Dev build with watch mode
yarn build              # Production build
yarn lint               # ESLint + TypeScript check + svelte-check
yarn test               # Run all tests (Jest, CI mode)
yarn test:dev           # Run tests in watch mode
yarn test -- --testPathPattern='Query' # Run tests matching a path pattern
yarn test -- -t 'filter' # Run tests matching a test name
```

## CLI Architecture (src/)

- **`cli.ts`** — Entry point. Parses args, initializes engine, reads vault, runs query, outputs results.
- **`init.ts`** — Initializes globals: `moment` on `globalThis`/`window`, `localStorage` stub, i18n, Settings, GlobalFilter, GlobalQuery, StatusRegistry.
- **`vault-reader.ts`** — Walks vault directory for `.md` files, builds `CachedMetadata` (listItems, sections, headings, tags) by scanning markdown, then uses `FileParser` from obsidian-tasks to produce `Task[]`.
- **`formatter.ts`** — Text output (uses `QueryResult.asMarkdown()`) and JSON output (serializes task fields).
- **`obsidian-shim.ts`** — Replacement for the `obsidian` npm package. Exports stub types and runtime implementations of `getAllTags()`, `parseFrontMatterTags()`, `Notice`, `debounce`, `Platform`.

## Architecture

### Core Data Flow

```
Obsidian Vault Files
  → Cache (event-driven, mutex-protected, 3-state: Cold→Initializing→Warm)
    → Task.fromLine() parsing
      → Query Engine (filter → group → sort → limit)
        → QueryRenderer → TaskLineRenderer → DOM
```

### Key Subsystems (src/)

- **Task/** — Core `Task` model (extends `ListItem`). Properties: status, priority, dates (created/start/scheduled/due/done/cancelled), recurrence, dependencies, tags. Key methods: `fromLine()`, `toggle()`, `handleNewStatus()`.

- **TaskSerializer/** — Two serialization strategies:
  - `DefaultTaskSerializer` — emoji-based format (📅 due, ⏳ scheduled, 🔺 priority, etc.)
  - `DataviewTaskSerializer` — bracket-based `[due:: date]` format
  - Selected via user settings (`TaskFormat` interface)

- **Query/** — Query parser and executor (`Query.ts`). Parses `tasks` code blocks into filter/sort/group/limit instructions.
  - **Query/Filter/** — 40+ field types. `Field.ts` is the base class. `BooleanField` handles AND/OR/NOT. `FunctionField` evaluates custom JS. `DateField` handles relative date comparisons.
  - **Query/Group/** — `TaskGroups` for hierarchical grouping with `Grouper` interface.
  - **Query/Sort/** — Chainable `Sorter` interface.
  - **Query/Explain/** — Human-readable query explanation for debugging.
  - **Query/Presets/** — Named query templates from settings.

- **Statuses/** — `StatusRegistry` (singleton) manages status types (TODO, DONE, IN_PROGRESS, CANCELLED, ON_HOLD, NON_TASK). Users can define custom statuses. `Status` has symbol, name, nextStatusSymbol, type.

- **Obsidian/Cache.ts** — Event-driven cache with debounced notifications (100ms). Subscribes to vault file events. Uses `async-mutex` for thread safety.

- **Renderer/** — `QueryRenderer` registers the `tasks` code block processor. `QueryRenderChild` handles lifecycle with IntersectionObserver for viewport optimization and midnight reloads for relative dates.

- **Scripting/** — `ExpandPlaceholders` handles `{{}}` template syntax. `TasksFile` provides file context (path, tags, frontmatter). `Expression`/`TaskExpression` for JS evaluation.

- **Config/** — `Settings.ts` defines global settings schema. `GlobalFilter` and `GlobalQuery` are singletons applied to all queries. `QueryFileDefaults` handles file property autocomplete.

- **i18n/** — i18next with 8 languages, English fallback.

- **Api/** — `TasksApiV1` exposes `createTaskLineModal()`, `editTaskLineModal()`, `executeToggleTaskDoneCommand()` for other plugins.

### Key Patterns

- **Singletons:** `StatusRegistry.getInstance()`, `GlobalFilter.getInstance()`, `GlobalQuery.getInstance()`
- **Strategy:** TaskSerializer variants, Field/Filter/Grouper/Sorter implementations
- **Observer:** `TasksEvents` (eventemitter2) decouples cache updates from renderers
- **Approval tests:** `.approved.*` files for snapshot testing (UI HTML, documentation samples, status diagrams)
- **Custom Jest matchers:** `tests/CustomMatchers/` — `toMatchTaskFromLine`, `toMatchTask`, `toBeValid`, `groupHeadingsToBe`, `toHaveExplanation`, etc. Auto-registered via setup file.
- **TaskBuilder:** Fluent test helper for constructing Task objects in tests.

## Code Style

- Single quotes, 4-space indentation, trailing commas, semicolons required
- 120-char print width (Prettier)
- Import order enforced by ESLint (`import/order` + `sort-imports`)
- Strict TypeScript: `noUnusedLocals`, `noUnusedParameters`, `noImplicitAny`
- Svelte components in `src/ui/`
- Unix line endings enforced
