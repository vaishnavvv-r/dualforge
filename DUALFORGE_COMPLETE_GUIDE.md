# DualForge v1.0 — Complete Codebase Guide

> **Who is this for?** Anyone — even a beginner coder — who wants to understand every single file, every function, and every design decision in the DualForge project. After reading this, you will understand the entire codebase from top to bottom.

---

## Table of Contents

1. [What Is DualForge? (The Big Picture)](#1-what-is-dualforge-the-big-picture)
2. [How the Whole System Works (Visual Flow)](#2-how-the-whole-system-works-visual-flow)
3. [Project Structure Overview](#3-project-structure-overview)
4. [Configuration Files (The Foundation)](#4-configuration-files-the-foundation)
   - 4.1 [package.json](#41-packagejson)
   - 4.2 [tsconfig.json](#42-tsconfigjson)
   - 4.3 [tsup.config.ts](#43-tsupconfigts)
   - 4.4 [vitest.config.ts](#44-vitestconfigts)
5. [The CLI Entry Point — bin/dualforge.ts](#5-the-cli-entry-point--bindualforgets)
6. [Module 1: spec/ — The Spec Parser](#6-module-1-spec--the-spec-parser)
   - 6.1 [spec-types.ts — The Data Shapes](#61-spec-typests--the-data-shapes)
   - 6.2 [spec-parser.ts — Reading & Validating YAML](#62-spec-parserts--reading--validating-yaml)
   - 6.3 [spec.test.ts — Tests](#63-spectestts--tests)
7. [Module 2: state/ — State & Feedback Management](#7-module-2-state--state--feedback-management)
   - 7.1 [state-manager.ts — Tracking Pipeline Progress](#71-state-managerts--tracking-pipeline-progress)
   - 7.2 [feedback-manager.ts — Reading/Writing Reviews](#72-feedback-managerts--readingwriting-reviews)
   - 7.3 [state.test.ts — Tests](#73-statetestts--tests)
8. [Module 3: agents/ — The AI Agent Wrappers](#8-module-3-agents--the-ai-agent-wrappers)
   - 8.1 [base-agent.ts — The Contract](#81-base-agentts--the-contract)
   - 8.2 [claude-agent.ts — The Coder](#82-claude-agentts--the-coder)
   - 8.3 [gemini-agent.ts — The Validator](#83-gemini-agentts--the-validator)
   - 8.4 [prompt-builder.ts — Building Instructions for Agents](#84-prompt-builderts--building-instructions-for-agents)
   - 8.5 [agents.test.ts — Tests](#85-agentstestts--tests)
9. [Module 4: orchestrator/ — The Brain](#9-module-4-orchestrator--the-brain)
   - 9.1 [module-queue.ts — Sorting Modules by Dependencies](#91-module-queuets--sorting-modules-by-dependencies)
   - 9.2 [orchestrator.ts — The Main Loop](#92-orchestratorts--the-main-loop)
   - 9.3 [orchestrator.test.ts — Tests](#93-orchestratortestts--tests)
10. [Module 5: commands/ — CLI Commands](#10-module-5-commands--cli-commands)
    - 10.1 [init.ts — Setting Up a New Project](#101-initts--setting-up-a-new-project)
    - 10.2 [run.ts — Running the Full Pipeline](#102-runts--running-the-full-pipeline)
    - 10.3 [status.ts — Checking Progress](#103-statusts--checking-progress)
    - 10.4 [resume.ts — Continuing After a Crash](#104-resumets--continuing-after-a-crash)
    - 10.5 [report.ts — Viewing Feedback](#105-reportts--viewing-feedback)
    - 10.6 [approve.ts — Manual Override](#106-approvets--manual-override)
    - 10.7 [commands.test.ts — Tests](#107-commandstestts--tests)
11. [Module 6: utils/ — Helper Utilities](#11-module-6-utils--helper-utilities)
    - 11.1 [logger.ts — Pretty Terminal Output](#111-loggerts--pretty-terminal-output)
    - 11.2 [cli-detector.ts — Checking if Tools Exist](#112-cli-detectorts--checking-if-tools-exist)
    - 11.3 [utils.test.ts — Tests](#113-utilstestts--tests)
12. [Module 7: templates/ — The Agent Prompt Templates](#12-module-7-templates--the-agent-prompt-templates)
    - 12.1 [spec.template.yaml](#121-spectemplateyaml)
    - 12.2 [config.template.yaml](#122-configtemplateyaml)
    - 12.3 [CODER.md](#123-codermd)
    - 12.4 [VALIDATOR.md](#124-validatormd)
13. [src/index.ts — The Public API](#13-srcindexts--the-public-api)
14. [How Everything Connects (The Full Call Chain)](#14-how-everything-connects-the-full-call-chain)
15. [Glossary of Key Terms](#15-glossary-of-key-terms)

---

## 1. What Is DualForge? (The Big Picture)

Imagine you want to build a software project, but instead of coding it all yourself, you have **two AI assistants**:

- **Claude Code** (the **Coder**) — writes the code and tests
- **Gemini CLI** (the **Validator**) — reviews the code, scores it, and gives feedback

DualForge is the **manager** that sits between them. It:

1. Reads your project specification (a YAML file describing what you want built)
2. Breaks it into **modules** (pieces of the project)
3. For each module, runs a **loop**:
   - Tells Claude to write the code
   - Runs the tests
   - Tells Gemini to review the code
   - If Gemini says "good enough" (score >= 8/10) → move to next module
   - If not → sends Gemini's feedback back to Claude and tries again
4. Keeps looping until the code is approved or a maximum number of tries is reached

**The key insight:** DualForge itself never writes any of YOUR code. It just orchestrates the two AI agents, passing messages between them through files on disk.

---

## 2. How the Whole System Works (Visual Flow)

```
                    YOU (the human)
                         |
                         v
              +--------------------+
              |   dualforge init   |  ← Creates .dualforge/ folder with templates
              +--------------------+
                         |
                         v
              +--------------------+
              |   dualforge run    |  ← Starts the pipeline
              +--------------------+
                         |
                         v
              +--------------------+
              |    Spec Parser     |  ← Reads your spec.yaml
              +--------------------+
                         |
                         v
              +--------------------+
              |   Module Queue     |  ← Sorts modules by dependency order
              +--------------------+
                         |
              For each module...
                         |
           +==============================+
           ‖       ORCHESTRATOR LOOP      ‖
           ‖                              ‖
           ‖  1. Build coder prompt       ‖
           ‖         |                    ‖
           ‖         v                    ‖
           ‖  +----------------+          ‖
           ‖  | Claude Code    | ← Writes code + tests
           ‖  +----------------+          ‖
           ‖         |                    ‖
           ‖         v                    ‖
           ‖  +----------------+          ‖
           ‖  |  Run Tests     |          ‖
           ‖  +----------------+          ‖
           ‖         |                    ‖
           ‖         v                    ‖
           ‖  +----------------+          ‖
           ‖  | Build validator prompt    ‖
           ‖  +----------------+          ‖
           ‖         |                    ‖
           ‖         v                    ‖
           ‖  +----------------+          ‖
           ‖  | Gemini CLI     | ← Reviews code, writes feedback file
           ‖  +----------------+          ‖
           ‖         |                    ‖
           ‖         v                    ‖
           ‖  Score >= 8 AND APPROVED?    ‖
           ‖    YES → next module         ‖
           ‖    NO  → go back to step 1   ‖
           ‖         (with feedback)      ‖
           ‖                              ‖
           ‖  Max 5 rounds, then escalate ‖
           +==============================+
                         |
                         v
              +--------------------+
              |  Pipeline Summary  |  ← Shows what passed/failed
              +--------------------+
```

### What lives on disk (the `.dualforge/` folder):

```
your-project/
└── .dualforge/
    ├── spec.yaml                    ← Your project specification
    ├── config.yaml                  ← Pipeline settings
    ├── state.json                   ← Current progress (which module, which round)
    ├── prompts/
    │   ├── CODER.md                 ← Instructions for Claude
    │   └── VALIDATOR.md             ← Instructions for Gemini
    ├── feedback/
    │   ├── backend-core-r1.md       ← Round 1 review
    │   ├── backend-core-r2.md       ← Round 2 review
    │   └── api-layer-r1.md          ← Another module's review
    └── logs/                        ← (reserved for future use)
```

---

## 3. Project Structure Overview

```
dualforge/                          ← Root of the project
├── package.json                    ← Project metadata + dependencies
├── tsconfig.json                   ← TypeScript compiler settings
├── tsup.config.ts                  ← Build tool configuration
├── vitest.config.ts                ← Test runner configuration
├── bin/
│   └── dualforge.ts                ← CLI entry point (what runs when you type "dualforge")
├── src/
│   ├── index.ts                    ← Public API (for importing as a library)
│   ├── spec/                       ← Module 1: Parses your project specification
│   │   ├── spec-types.ts           ← TypeScript type definitions
│   │   ├── spec-parser.ts          ← YAML parser + validator
│   │   └── spec.test.ts            ← Tests
│   ├── state/                      ← Module 2: Tracks progress on disk
│   │   ├── state-manager.ts        ← Reads/writes state.json
│   │   ├── feedback-manager.ts     ← Reads/writes feedback markdown files
│   │   └── state.test.ts           ← Tests
│   ├── agents/                     ← Module 3: Wraps the AI CLIs
│   │   ├── base-agent.ts           ← Interface (contract) for any agent
│   │   ├── claude-agent.ts         ← Runs the `claude` command
│   │   ├── gemini-agent.ts         ← Runs the `gemini` command
│   │   ├── prompt-builder.ts       ← Assembles the text prompts sent to agents
│   │   └── agents.test.ts          ← Tests
│   ├── orchestrator/               ← Module 4: The main brain / loop
│   │   ├── module-queue.ts         ← Sorts modules by dependencies
│   │   ├── orchestrator.ts         ← The coder→validator loop
│   │   └── orchestrator.test.ts    ← Tests
│   ├── commands/                   ← Module 5: CLI commands
│   │   ├── init.ts                 ← "dualforge init"
│   │   ├── run.ts                  ← "dualforge run"
│   │   ├── status.ts              ← "dualforge status"
│   │   ├── resume.ts              ← "dualforge resume"
│   │   ├── report.ts              ← "dualforge report <module>"
│   │   ├── approve.ts             ← "dualforge approve <module>"
│   │   └── commands.test.ts       ← Tests
│   ├── templates/                  ← Module 6: Default template files
│   │   ├── spec.template.yaml     ← Starter spec for new projects
│   │   ├── config.template.yaml   ← Default pipeline config
│   │   ├── CODER.md               ← Default coder instructions
│   │   └── VALIDATOR.md           ← Default validator instructions
│   └── utils/                     ← Helper utilities
│       ├── logger.ts              ← Colored output + spinners
│       ├── cli-detector.ts        ← Checks if claude/gemini are installed
│       └── utils.test.ts          ← Tests
└── templates/                     ← Copy of src/templates/ (shipped in npm package)
```

---

## 4. Configuration Files (The Foundation)

These files tell the build tools how to compile, test, and package DualForge.

### 4.1 package.json

**What is it?** Every Node.js project has one. It's the project's ID card — it tells npm (the package manager) everything about the project.

```json
{
  "name": "dualforge",
```
The package name. When someone does `npm install dualforge`, this is what they install.

```json
  "version": "1.0.0",
```
Semantic versioning. `1.0.0` means: major version 1, no minor updates, no patches.

```json
  "type": "module",
```
**Critical.** This tells Node.js to use modern ES Modules (`import/export`) instead of old-style CommonJS (`require()`). Every `.js` file in this project uses `import` syntax because of this line.

```json
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
```
When someone does `import { Orchestrator } from 'dualforge'`, Node.js loads `dist/index.js`. The `types` field tells TypeScript where to find type definitions.

```json
  "bin": {
    "dualforge": "./dist/dualforge.js"
  },
```
**This makes it a CLI tool.** When someone installs globally with `npm install -g dualforge`, they can type `dualforge` in their terminal and it runs `./dist/dualforge.js`.

```json
  "files": ["dist/", "templates/"],
```
When published to npm, ONLY these folders are included. Source code (`src/`) is excluded to keep the package small.

```json
  "scripts": {
    "build": "tsup",           // Compile TypeScript → JavaScript
    "test": "vitest run",      // Run tests once
    "test:watch": "vitest",    // Run tests and re-run on file changes
    "dev": "tsx bin/dualforge.ts"  // Run CLI directly from TypeScript (dev mode)
  },
```
These are shortcuts. `npm test` runs `vitest run`. `npm run build` runs `tsup`.

**Dependencies** (what the project needs to run):
| Package | What It Does |
|---------|-------------|
| `chalk` | Colors text in the terminal (red errors, green success) |
| `chokidar` | Watches files for changes (reserved for future use) |
| `commander` | Builds the CLI — parses commands like `dualforge init` |
| `execa` | Runs shell commands (like `claude -p "..."`) from JavaScript |
| `ora` | Shows animated spinners in the terminal |
| `typescript` | The TypeScript compiler |
| `yaml` | Parses YAML files into JavaScript objects |

**Dev Dependencies** (only needed during development):
| Package | What It Does |
|---------|-------------|
| `@types/node` | TypeScript type definitions for Node.js APIs |
| `tsup` | Bundles TypeScript into distributable JavaScript |
| `tsx` | Runs TypeScript files directly without compiling first |
| `vitest` | Test runner (like Jest but faster, built for TypeScript) |

---

### 4.2 tsconfig.json

**What is it?** Tells the TypeScript compiler how to behave.

```json
{
  "compilerOptions": {
    "target": "ES2022",
```
Output JavaScript that uses ES2022 features (like `Array.at()`, top-level `await`). This means we need Node.js 18+.

```json
    "module": "ESNext",
```
Use the newest ES module syntax (`import`/`export`).

```json
    "moduleResolution": "bundler",
```
Resolve imports the way bundlers like tsup do — this lets us write `import './file.js'` even though the source is `.ts`.

```json
    "strict": true,
```
**Turn on ALL strict type checks.** This means TypeScript will yell at you for:
- Using `any` implicitly
- Potentially `null` values not being checked
- Missing return types in some cases
This catches bugs at compile time instead of runtime.

```json
    "outDir": "dist",
```
Compiled JavaScript goes into the `dist/` folder.

```json
    "declaration": true,
```
Also generate `.d.ts` files (type definitions) so other TypeScript projects can use our types.

```json
    "esModuleInterop": true,
```
Makes it easier to import CommonJS packages (like some older npm packages) using `import` syntax.

```json
    "skipLibCheck": true,
```
Don't type-check the `node_modules/` — this speeds up compilation significantly.

```json
  },
  "include": ["src/**/*", "bin/**/*"]
```
Only compile files in `src/` and `bin/`. Ignore everything else (tests are handled by vitest separately).

---

### 4.3 tsup.config.ts

**What is it?** Configuration for tsup, our build tool. tsup takes TypeScript files and produces optimized JavaScript bundles.

```typescript
import { defineConfig } from 'tsup'

export default defineConfig([
```
We export an **array** of configs — this means tsup builds TWO separate bundles:

```typescript
  {
    entry: { dualforge: 'bin/dualforge.ts' },
    format: ['esm'],
    dts: true,
    clean: true,
    target: 'node20',
    banner: { js: '#!/usr/bin/env node' },
  },
```
**Bundle 1: The CLI.** Takes `bin/dualforge.ts` and bundles it + all its imports into a single `dist/dualforge.js` file.
- `format: ['esm']` — output ES module format
- `dts: true` — also generate type definitions
- `clean: true` — delete old `dist/` contents before building
- `target: 'node20'` — optimize for Node.js 20+
- `banner` — adds `#!/usr/bin/env node` as the very first line, which tells Unix/Mac systems "run this with Node.js" when the file is executed directly

```typescript
  {
    entry: { index: 'src/index.ts' },
    format: ['esm'],
    dts: true,
    target: 'node20',
  },
```
**Bundle 2: The Library.** Takes `src/index.ts` and bundles it into `dist/index.js`. This is for people who want to `import { Orchestrator } from 'dualforge'` in their own code.

---

### 4.4 vitest.config.ts

**What is it?** Configuration for vitest, our test runner.

```typescript
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
  },
})
```

- `globals: true` — makes `describe`, `it`, `expect` available without importing them (though we import them anyway for clarity)
- `include` — only run files matching `*.test.ts` inside `src/`

---

## 5. The CLI Entry Point — bin/dualforge.ts

**File:** `bin/dualforge.ts`
**Purpose:** This is what runs when you type `dualforge` in your terminal. It's the front door of the entire application.

```typescript
import { Command } from 'commander'
```
`Commander` is a library that makes it easy to build CLI tools. It handles parsing command-line arguments, showing help text, and routing to the right function.

```typescript
import { init } from '../src/commands/init.js'
import { run } from '../src/commands/run.js'
import { status } from '../src/commands/status.js'
import { resume } from '../src/commands/resume.js'
import { report } from '../src/commands/report.js'
import { approve } from '../src/commands/approve.js'
```
Import each command handler. Each of these is a function in a separate file.

```typescript
const program = new Command()
  .name('dualforge')
  .description('Dual-agent AI coding pipeline: Claude codes, Gemini validates')
  .version('1.0.0')
```
Create the main program. `.name()` sets what appears in help text. `.version()` enables `dualforge --version`.

```typescript
program
  .command('init')
  .description('Initialize DualForge in current directory')
  .action(init)
```
When someone types `dualforge init`, Commander calls the `init` function from `commands/init.ts`.

The pattern repeats for each command:
- `dualforge run` → calls `run()`
- `dualforge status` → calls `status()`
- `dualforge resume` → calls `resume()`
- `dualforge report <module>` → calls `report(moduleId)` (the `<module>` part becomes a function argument)
- `dualforge approve <module>` → calls `approve(moduleId)`

```typescript
program.parse()
```
This tells Commander to read `process.argv` (the actual command-line arguments) and figure out which command to run.

**How Commander routes commands:**
```
User types:   dualforge report backend-core
                  │        │        │
                  │        │        └── argument: "backend-core"
                  │        └── command: "report"
                  └── program name

Commander calls: report("backend-core")
```

---

## 6. Module 1: spec/ — The Spec Parser

This module is responsible for **reading and validating** the user's project specification file (`spec.yaml`).

### 6.1 spec-types.ts — The Data Shapes

**File:** `src/spec/spec-types.ts`
**Purpose:** Defines TypeScript interfaces — these are like blueprints that describe the shape of data. They don't contain any logic; they just say "this object should have these fields of these types."

```typescript
export interface DualForgeSpec {
  project: ProjectConfig
  stack: StackConfig
  architecture: ArchitectureConfig
  modules: ModuleConfig[]
  validation_rules: ValidationRules
}
```
**`DualForgeSpec`** is the top-level shape. It represents the entire `spec.yaml` file. It has 5 sections:

1. **`project`** — basic info about the project:
```typescript
export interface ProjectConfig {
  name: string          // "my-cool-app"
  description: string   // "A task management app"
  version: string       // "1.0.0"
}
```

2. **`stack`** — what technologies are used:
```typescript
export interface StackConfig {
  language: string      // "TypeScript"
  runtime: string       // "Node.js 20"
  framework?: string    // "Express" (optional — the ? means it can be missing)
  testing?: string      // "vitest" (optional)
  [key: string]: string | undefined  // allows ANY additional string keys
}
```
The `[key: string]` is an **index signature** — it means you can add any extra keys like `database: "PostgreSQL"`.

3. **`architecture`** — how the code is organized:
```typescript
export interface ArchitectureConfig {
  pattern: string       // "clean-architecture"
  description?: string  // optional description
  layers?: string[]     // ["entities", "use-cases", "interfaces"]
  [key: string]: unknown  // allows any extra fields of any type
}
```

4. **`modules`** — the individual pieces to build (this is the most important part):
```typescript
export interface ModuleConfig {
  id: string                    // "backend-core" — unique identifier
  name: string                  // "Backend Core" — human-readable name
  path: string                  // "src/backend/core/" — where code goes
  depends_on: string[]          // ["auth"] — module IDs this one needs built first
  description: string           // what this module does
  deliverables: string[]        // what the coder must produce
  test_requirements: string[]   // what tests the coder must write
}
```
Think of each module as a work order: "Build this thing, at this location, and make sure these tests exist."

5. **`validation_rules`** — pipeline settings:
```typescript
export interface ValidationRules {
  max_iterations: number        // 5 — max coder/validator rounds before giving up
  approval_threshold: number    // 8 — minimum score (out of 10) to pass
  required_checks: string[]     // ["tests_pass", "no_critical_issues"]
}
```

6. **`ModuleStatus`** — the possible states a module can be in:
```typescript
export type ModuleStatus = 'pending' | 'in_progress' | 'approved' | 'failed' | 'escalated'
```
This is a **union type** — a module's status can ONLY be one of these five strings. TypeScript will error if you try to set it to anything else.

The lifecycle: `pending` → `in_progress` → `approved` (or `failed`/`escalated`)

---

### 6.2 spec-parser.ts — Reading & Validating YAML

**File:** `src/spec/spec-parser.ts`
**Purpose:** Takes raw YAML text, parses it into JavaScript objects, validates everything is correct, and returns a typed `DualForgeSpec` object.

**Why validation matters:** Users write YAML by hand. They might forget a field, misspell something, or create modules that depend on each other in a circle. This parser catches ALL those mistakes early and gives clear error messages instead of cryptic crashes later.

```typescript
export class SpecParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SpecParseError'
  }
}
```
A **custom error class**. By extending `Error`, we can throw `SpecParseError` and catch it specifically. The `this.name = 'SpecParseError'` makes the error type show up in stack traces.

```typescript
export async function parseSpecFile(filePath: string): Promise<DualForgeSpec> {
  const content = await readFile(filePath, 'utf-8')
  return parseSpec(content)
}
```
**`parseSpecFile`** is a convenience function. It reads a file from disk and passes its contents to `parseSpec`. The `async` keyword means it returns a `Promise` — file reading takes time, so this is asynchronous.

```typescript
export function parseSpec(yamlContent: string): DualForgeSpec {
  const raw = parseYaml(yamlContent)
```
The main parsing function. `parseYaml` (from the `yaml` npm package) converts YAML text into a JavaScript object. For example:
```yaml
project:
  name: MyApp
```
becomes:
```javascript
{ project: { name: 'MyApp' } }
```

```typescript
  if (!raw || typeof raw !== 'object') {
    throw new SpecParseError('Spec file is empty or not a valid YAML object')
  }
```
First safety check: if the YAML file is empty or contains just a string/number instead of an object, fail immediately.

Then comes a sequence of validation functions:
```typescript
  validateProject(raw)          // Check project section exists and has required fields
  validateStack(raw)            // Check stack section
  validateArchitecture(raw)     // Check architecture section
  const modules = validateModules(raw)  // Check all modules, return typed array
  validateModuleDependencies(modules)   // Check all depends_on IDs actually exist
  detectCircularDependencies(modules)   // Check for circular dependency loops
  const validationRules = validateValidationRules(raw)  // Check rules, use defaults if missing
```

Each validation function follows the same pattern. Let's look at one:

```typescript
function validateProject(raw: Record<string, unknown>): void {
  if (!raw.project || typeof raw.project !== 'object') {
    throw new SpecParseError('Missing required field: project')
  }
  const project = raw.project as Record<string, unknown>
  for (const field of ['name', 'description', 'version']) {
    if (!project[field] || typeof project[field] !== 'string') {
      throw new SpecParseError(`Missing required field: project.${field}`)
    }
  }
}
```
- Check if `project` exists and is an object
- Loop through required fields (`name`, `description`, `version`)
- For each, check it exists and is a string
- If anything is wrong, throw a descriptive error

**`validateModules`** is the most complex validator:

```typescript
function validateModules(raw: Record<string, unknown>): ModuleConfig[] {
  // ...
  const ids = new Set<string>()

  return raw.modules.map((mod: unknown, index: number) => {
```
It uses a `Set` to track IDs — a Set is like an array but only stores unique values. This is used to detect duplicate module IDs.

```typescript
    const id = m.id as string
    if (ids.has(id)) {
      throw new SpecParseError(`Duplicate module id: "${id}"`)
    }
    ids.add(id)
```
If we've seen this ID before, throw an error. Otherwise, add it to the set.

**`detectCircularDependencies`** uses a graph algorithm called **Depth-First Search (DFS)**:

```typescript
function detectCircularDependencies(modules: ModuleConfig[]): void {
  const graph = new Map<string, string[]>()
  for (const mod of modules) {
    graph.set(mod.id, mod.depends_on)
  }
```
First, build a graph. Each module ID maps to its list of dependencies.

```typescript
  const visited = new Set<string>()   // Nodes we've fully explored
  const inStack = new Set<string>()   // Nodes currently being explored
  const path: string[] = []           // Current path for error messages
```
Three tracking sets:
- `visited`: modules we've completely finished checking
- `inStack`: modules we're currently in the middle of checking (if we see one of these again, it's a cycle!)
- `path`: the current chain we're following, for error messages

```typescript
  function dfs(nodeId: string): void {
    if (inStack.has(nodeId)) {
      // We're trying to visit a node that's currently being explored
      // This means we've gone in a circle!
      const cycleStart = path.indexOf(nodeId)
      const cycle = path.slice(cycleStart).concat(nodeId)
      throw new SpecParseError(
        `Circular dependency detected: ${cycle.join(' → ')}`
      )
    }
```
The key insight: if a node is in `inStack`, we're currently exploring its dependency tree. Seeing it again means there's a loop. The error message shows the exact cycle: `A → B → C → A`.

```typescript
    if (visited.has(nodeId)) return  // Already fully explored, skip

    visited.add(nodeId)
    inStack.add(nodeId)
    path.push(nodeId)

    const deps = graph.get(nodeId) || []
    for (const dep of deps) {
      dfs(dep)  // Recursively explore each dependency
    }

    path.pop()              // Done exploring this node
    inStack.delete(nodeId)  // Remove from "currently exploring"
  }
```

**`validateValidationRules`** provides sensible defaults:
```typescript
function validateValidationRules(raw: Record<string, unknown>): ValidationRules {
  const defaults: ValidationRules = {
    max_iterations: 5,
    approval_threshold: 8,
    required_checks: ['tests_pass', 'no_critical_issues'],
  }

  if (!raw.validation_rules || typeof raw.validation_rules !== 'object') {
    return defaults  // If the section is missing entirely, use defaults
  }
```
This is a "forgiving" validator — if the user doesn't specify validation rules, we use sensible defaults instead of throwing an error.

---

### 6.3 spec.test.ts — Tests

**File:** `src/spec/spec.test.ts`
**Purpose:** Verifies the spec parser works correctly in all scenarios.

The test file defines a **valid spec** as a YAML string constant, then tests:

| Test | What It Verifies |
|------|-----------------|
| `should parse a valid spec` | All fields are correctly extracted from YAML |
| `should use default validation_rules when not provided` | Defaults kick in when section is missing |
| `should throw on empty content` | Empty YAML fails gracefully |
| `should throw when project is missing` | Missing top-level section detected |
| `should throw when project.name is missing` | Missing nested field detected |
| `should throw when stack is missing` | Missing stack section detected |
| `should throw when modules is not an array` | Wrong type detected |
| `should throw on empty modules array` | Empty array caught |
| `should throw when a module has missing fields` | Missing module field caught |
| `should throw on duplicate module IDs` | Duplicate detection works |
| `should throw when a dependency references a non-existent module` | Bad dependency caught |
| `should detect circular dependencies` | 2-node cycle detected (A→B→A) |
| `should detect 3-node circular dependencies` | 3-node cycle detected (A→C→B→A) |

---

## 7. Module 2: state/ — State & Feedback Management

This module is the **memory** of the pipeline. It tracks what's been done and stores reviews.

### 7.1 state-manager.ts — Tracking Pipeline Progress

**File:** `src/state/state-manager.ts`
**Purpose:** Read and write `.dualforge/state.json` — the file that tracks which modules have been processed, their scores, and the current round.

**Data shapes:**

```typescript
export interface ModuleState {
  status: ModuleStatus    // 'pending', 'in_progress', 'approved', etc.
  rounds: number          // how many coder/validator rounds happened
  scores: number[]        // score from each round: [6, 7, 9]
  approved_at: string | null  // ISO timestamp when approved, or null
}
```
Each module has its own state object tracking its lifecycle.

```typescript
export interface PipelineState {
  project: string             // project name
  started_at: string          // when the pipeline was started
  current_module: string | null  // which module is currently being processed
  current_round: number       // which round of that module
  modules: Record<string, ModuleState>  // all module states, keyed by module ID
}
```
`Record<string, ModuleState>` is TypeScript for "an object where keys are strings and values are ModuleState". It looks like:
```json
{
  "core": { "status": "approved", "rounds": 2, "scores": [6, 9], "approved_at": "..." },
  "api": { "status": "pending", "rounds": 0, "scores": [], "approved_at": null }
}
```

**The StateManager class:**

```typescript
export class StateManager {
  private statePath: string

  constructor(baseDir: string) {
    this.statePath = join(baseDir, '.dualforge', 'state.json')
  }
```
When you create a `new StateManager('/my/project')`, it knows the state file lives at `/my/project/.dualforge/state.json`.

```typescript
  async initialize(spec: DualForgeSpec): Promise<PipelineState> {
    const modules: Record<string, ModuleState> = {}
    for (const mod of spec.modules) {
      modules[mod.id] = {
        status: 'pending',
        rounds: 0,
        scores: [],
        approved_at: null,
      }
    }
```
**`initialize`** creates fresh state from a spec. Every module starts as `pending` with 0 rounds and no scores.

```typescript
  async updateModule(
    moduleId: string,
    updates: Partial<ModuleState>
  ): Promise<PipelineState> {
    const state = await this.load()
    if (!state.modules[moduleId]) {
      throw new Error(`Module "${moduleId}" not found in state`)
    }
    state.modules[moduleId] = { ...state.modules[moduleId], ...updates }
```
**`updateModule`** is the workhorse. `Partial<ModuleState>` means you can pass just the fields you want to change:
```typescript
// Only update status and rounds, keep scores and approved_at unchanged
await stateManager.updateModule('core', { status: 'in_progress', rounds: 1 })
```
The **spread operator** (`...`) merges old values with new ones: `{ ...oldState, ...updates }` means "take everything from oldState, then overwrite with anything in updates."

```typescript
    if (updates.status === 'approved') {
      state.modules[moduleId].approved_at = new Date().toISOString()
    }
```
**Automatic timestamp:** When a module is approved, we automatically record when it happened.

---

### 7.2 feedback-manager.ts — Reading/Writing Reviews

**File:** `src/state/feedback-manager.ts`
**Purpose:** Manages the markdown files in `.dualforge/feedback/`. Each time the validator reviews a module, it writes a file like `backend-core-r1.md`.

```typescript
export interface FeedbackReport {
  moduleId: string                          // "backend-core"
  round: number                             // 1
  score: number                             // 7
  status: 'APPROVED' | 'NEEDS_REVISION'     // the verdict
  content: string                           // full markdown content
}
```

**Key methods:**

```typescript
getFeedbackPath(moduleId: string, round: number): string {
  return join(this.feedbackDir, `${moduleId}-r${round}.md`)
}
```
Naming convention: `{module-id}-r{round}.md`. So `core-r1.md`, `core-r2.md`, `api-r1.md`.

```typescript
async getLatestFeedback(moduleId: string): Promise<FeedbackReport | null> {
  const files = await readdir(this.feedbackDir)
  const moduleFiles = files
    .filter((f) => f.startsWith(`${moduleId}-r`) && f.endsWith('.md'))
    .sort()
```
**`getLatestFeedback`** lists all files in the feedback directory, filters to only this module's files, sorts alphabetically (which also sorts by round number since `r1` < `r2` < `r10`), and returns the last one.

```typescript
extractScore(content: string): number {
  const scoreMatch = content.match(/##\s*Score:\s*(\d+)\s*\/\s*10/i)
  if (scoreMatch) {
    return parseInt(scoreMatch[1], 10)
  }
  const altMatch = content.match(/Score:\s*(\d+)\s*\/\s*10/i)
  if (altMatch) {
    return parseInt(altMatch[1], 10)
  }
  return 0
}
```
**`extractScore`** uses **regular expressions** (regex) to pull the score number out of markdown text. It looks for patterns like `## Score: 7/10` or `Score: 7/10`.

Breaking down the regex `/##\s*Score:\s*(\d+)\s*\/\s*10/i`:
- `##` — literal `##`
- `\s*` — zero or more whitespace characters
- `Score:` — literal text
- `(\d+)` — **capture group**: one or more digits (this is the score we want)
- `\/` — literal `/` (escaped because `/` is the regex delimiter)
- `10` — literal `10`
- `i` — case-insensitive flag

```typescript
extractStatus(content: string): 'APPROVED' | 'NEEDS_REVISION' {
  if (/Status:\s*APPROVED/i.test(content)) {
    return 'APPROVED'
  }
  return 'NEEDS_REVISION'
}
```
Looks for `Status: APPROVED` anywhere in the text. If not found, defaults to `NEEDS_REVISION`.

---

### 7.3 state.test.ts — Tests

Tests for both managers using **temporary directories** — each test gets a fresh temp folder, runs its operations, then cleans up:

```typescript
beforeEach(async () => {
  tmpDir = await mkdtemp(join(tmpdir(), 'dualforge-test-'))  // Create /tmp/dualforge-test-abc123
  stateManager = new StateManager(tmpDir)
})

afterEach(async () => {
  await rm(tmpDir, { recursive: true, force: true })  // Delete it all when done
})
```

| Test | What It Verifies |
|------|-----------------|
| Initialize state from spec | All modules start as pending with empty scores |
| Persist and load state | Write → read round-trips correctly |
| Update module status | Partial updates work, persist to disk |
| Set approved_at automatically | Timestamp is set when status becomes 'approved' |
| Update scores | Score array grows with each round |
| Set current module and round | Progress tracking works |
| Throw on non-existent module | Error handling for bad module IDs |
| Check if state exists | `exists()` returns false before init, true after |
| Write and read feedback | Markdown files round-trip correctly |
| Return null for non-existent feedback | Graceful handling of missing files |
| Parse score from feedback | Regex extraction works |
| Parse NEEDS_REVISION status | Status detection works |
| Parse APPROVED status | Status detection works |
| Get latest feedback | Returns most recent round |
| Get all feedback | Returns all rounds in order |
| Return empty for non-existent module | No crash on missing module |
| Return 0 for malformed feedback | Graceful handling of bad format |
| Parse feedback into FeedbackReport | Full parsing pipeline works |

---

## 8. Module 3: agents/ — The AI Agent Wrappers

This module wraps the external AI CLI tools so the rest of the codebase doesn't need to know the details of how to run `claude` or `gemini`.

### 8.1 base-agent.ts — The Contract

**File:** `src/agents/base-agent.ts`
**Purpose:** Defines the **interface** (contract) that any agent must follow.

```typescript
export interface AgentResult {
  success: boolean    // did the command exit with code 0?
  output: string      // what the agent printed to stdout/stderr
  exitCode: number    // the process exit code (0 = success, anything else = failure)
  duration: number    // how long it took in milliseconds
}
```
Every agent call returns this same shape, regardless of whether it's Claude, Gemini, or a mock.

```typescript
export interface Agent {
  name: string
  execute(prompt: string, workingDir: string): Promise<AgentResult>
  isAvailable(): Promise<boolean>
}
```
**Any agent must have:**
- `name` — a human-readable identifier
- `execute()` — take a prompt string and a working directory, run the agent, return a result
- `isAvailable()` — check if the CLI tool is installed on this machine

**Why use an interface?** This is the **Strategy pattern** from object-oriented design. The orchestrator doesn't care whether it's talking to Claude, Gemini, or a mock test agent — it just calls `agent.execute(prompt, dir)`. You could add a new agent (e.g., ChatGPT) by just implementing this interface.

---

### 8.2 claude-agent.ts — The Coder

**File:** `src/agents/claude-agent.ts`
**Purpose:** Wraps the `claude` CLI command.

```typescript
const AGENT_TIMEOUT = 30 * 60 * 1000 // 30 minutes
```
Agents get 30 minutes max. This prevents runaway processes from hanging forever.

```typescript
export class ClaudeAgent implements Agent {
  name = 'claude-code'
```
`implements Agent` tells TypeScript "this class promises to have all the methods defined in the Agent interface." If we forget one, TypeScript will error.

```typescript
  async isAvailable(): Promise<boolean> {
    try {
      await execa('claude', ['--version'])
      return true
    } catch {
      return false
    }
  }
```
**Check if Claude is installed.** Run `claude --version`. If it succeeds, the CLI is installed. If it throws an error (command not found), return `false`.

```typescript
  async execute(prompt: string, workingDir: string): Promise<AgentResult> {
    const startTime = Date.now()

    try {
      const result = await execa('claude', ['-p', prompt, '--dangerously-skip-permissions'], {
        cwd: workingDir,
        timeout: AGENT_TIMEOUT,
        reject: false,
      })
```
**This is the core of the Coder agent.** It runs:
```
claude -p "Your prompt here..." --dangerously-skip-permissions
```
- `-p` — pass the prompt as a command-line argument
- `--dangerously-skip-permissions` — allows Claude to read/write files without asking
- `cwd: workingDir` — run the command in the user's project directory
- `timeout: AGENT_TIMEOUT` — kill the process after 30 minutes
- `reject: false` — don't throw an exception if the command fails (we handle failures ourselves)

```typescript
      return {
        success: result.exitCode === 0,
        output: result.stdout + (result.stderr ? `\n${result.stderr}` : ''),
        exitCode: result.exitCode ?? 1,
        duration: Date.now() - startTime,
      }
```
Combine stdout and stderr into one output string. Calculate duration from start to finish.

```typescript
    } catch (error) {
      const err = error as Error & { timedOut?: boolean }
      return {
        success: false,
        output: err.timedOut
          ? 'Agent timed out after 30 minutes'
          : `Agent crashed: ${err.message}`,
        exitCode: 1,
        duration: Date.now() - startTime,
      }
    }
```
**Error handling:** If the process crashes entirely (not just a non-zero exit code), we catch the exception. `execa` adds a `timedOut` property when the timeout triggers, so we can give a specific message.

---

### 8.3 gemini-agent.ts — The Validator

**File:** `src/agents/gemini-agent.ts`
**Purpose:** Identical structure to ClaudeAgent but runs the `gemini` CLI.

The only differences:
- `name = 'gemini-cli'`
- Runs `gemini -p "..." --yolo` instead of `claude -p "..." --dangerously-skip-permissions`
- `--yolo` is Gemini CLI's flag to allow automated execution without confirmations

---

### 8.4 prompt-builder.ts — Building Instructions for Agents

**File:** `src/agents/prompt-builder.ts`
**Purpose:** Constructs the text prompts that get sent to each agent. This is the most critical piece for quality — the better the prompts, the better the agents perform.

```typescript
export interface TestResult {
  passed: boolean       // did all tests pass?
  output: string        // raw test output
  testsRun: number      // total number of tests
  testsPassed: number   // how many passed
  coverage?: string     // code coverage percentage (optional)
}
```

The PromptBuilder assembles prompts from multiple pieces:

```typescript
export class PromptBuilder {
  private baseDir: string

  constructor(baseDir: string) {
    this.baseDir = baseDir  // project root directory
  }
```

**`buildCoderPrompt`** — What gets sent to Claude:

```typescript
  async buildCoderPrompt(
    module: ModuleConfig,
    round: number,
    feedback: FeedbackReport | null
  ): Promise<string> {
    const template = await this.loadTemplate('CODER.md')
    const parts: string[] = []
```
First, try to load the custom CODER.md template from `.dualforge/prompts/`. If it doesn't exist, use a default instruction.

The prompt is built by pushing strings into a `parts` array, then joining them with newlines. The assembled prompt looks like:

**Round 1 (no feedback):**
```
[CODER.md template content]

## Module: backend-core
Description: Entity definitions, use cases, business rules
Path: src/backend/core/

## Deliverables
- User, Task, Project entities
- CreateTask, AssignTask, CompleteTask use cases

## Test Requirements
- Unit test each use case
- Edge cases: empty inputs, invalid states

## Instructions
1. Create all files in src/backend/core/
2. Write tests in src/backend/core/__tests__/
3. Run tests with: npm test -- --filter=src/backend/core/
4. Ensure ALL tests pass before finishing
```

**Round 2+ (with feedback):**
```
[...same as above, plus:]

## Feedback From Validator (Round 1, Score: 6/10)
[full feedback markdown content]

FIX ALL CRITICAL ISSUES. Re-run tests.
```

```typescript
    if (round > 1 && feedback) {
      parts.push('')
      parts.push(`## Feedback From Validator (Round ${feedback.round}, Score: ${feedback.score}/10)`)
      parts.push(feedback.content)
      parts.push('')
      parts.push('FIX ALL CRITICAL ISSUES. Re-run tests.')
    }
```
This is the feedback loop! On round 2+, the coder gets the validator's previous review injected into their prompt.

**`buildValidatorPrompt`** — What gets sent to Gemini:

Similar structure but includes test results and a strict output format:

```typescript
    if (testResult) {
      parts.push('## Test Results')
      parts.push(`${testResult.testsPassed}/${testResult.testsRun} tests passed`)
```
The validator sees how many tests passed/failed.

```typescript
      if (!testResult.passed) {
        parts.push('### Test Output')
        parts.push('```')
        parts.push(testResult.output)
        parts.push('```')
      }
```
If tests failed, the validator sees the full error output.

The prompt also includes a strict output format template so Gemini writes its review in a parseable format.

**`loadTemplate`** — tries to load a custom prompt template:
```typescript
  private async loadTemplate(filename: string): Promise<string | null> {
    const templatePath = join(this.baseDir, '.dualforge', 'prompts', filename)
    if (!existsSync(templatePath)) {
      return null  // No custom template, use default
    }
    return readFile(templatePath, 'utf-8')
  }
```

---

### 8.5 agents.test.ts — Tests

Tests focus on the PromptBuilder (since actual Claude/Gemini calls are tested via mocks):

| Test | What It Verifies |
|------|-----------------|
| Correct coder prompt round 1 | Contains module info, deliverables, instructions, NO feedback |
| Includes feedback for round 2+ | Feedback section appears with score |
| Correct validator prompt with test results | Shows test pass/fail counts and coverage |
| Test failure output included | When tests fail, full output is in the prompt |
| Uses custom CODER.md | Custom template file overrides default |
| Uses custom VALIDATOR.md | Custom template file overrides default |
| Mock agent implements interface | Agent interface contract is satisfied |
| Unavailable agent | `isAvailable()` returns false correctly |
| Agent crash | Crash produces a graceful error result |
| Agent timeout | Timeout produces a specific error message |

---

## 9. Module 4: orchestrator/ — The Brain

This is the heart of DualForge — the module that runs the entire coder→validator loop.

### 9.1 module-queue.ts — Sorting Modules by Dependencies

**File:** `src/orchestrator/module-queue.ts`
**Purpose:** Takes an unordered list of modules and sorts them so that dependencies come first.

**The problem:** If module B depends on module A, we must build A before B. If modules are given in random order, we need to figure out the correct build order.

**The algorithm: Kahn's Topological Sort**

```
Given: A (no deps), B (depends on A), C (depends on B)
Random order: [C, A, B]
Sorted order: [A, B, C]  ← A first because nothing depends on it,
                             B next because A is done,
                             C last because B is done
```

```typescript
export function topologicalSort(modules: ModuleConfig[]): ModuleConfig[] {
  const moduleMap = new Map<string, ModuleConfig>()  // id → full module object
  const inDegree = new Map<string, number>()         // id → number of dependencies
  const adjacency = new Map<string, string[]>()      // id → modules that depend on this one
```

Three data structures:
1. **moduleMap**: quick lookup of module objects by ID
2. **inDegree**: how many dependencies each module has (0 = ready to build)
3. **adjacency**: reverse dependency map ("if I'm done, who can start?")

```typescript
  for (const mod of modules) {
    moduleMap.set(mod.id, mod)
    inDegree.set(mod.id, 0)       // Start everyone at 0
    adjacency.set(mod.id, [])     // Start with empty neighbor lists
  }

  for (const mod of modules) {
    for (const dep of mod.depends_on) {
      adjacency.get(dep)!.push(mod.id)  // dep enables mod
      inDegree.set(mod.id, (inDegree.get(mod.id) || 0) + 1)  // mod has one more dependency
    }
  }
```

**Example after setup:**
```
Modules: A (no deps), B (depends on A), C (depends on A and B)

inDegree: { A: 0, B: 1, C: 2 }
adjacency: { A: [B, C], B: [C], C: [] }
```

```typescript
  const queue: string[] = []
  for (const [id, degree] of inDegree) {
    if (degree === 0) {
      queue.push(id)  // Modules with no dependencies are ready immediately
    }
  }
```
Start with modules that have zero dependencies.

```typescript
  const sorted: ModuleConfig[] = []

  while (queue.length > 0) {
    queue.sort()                    // Alphabetical for deterministic order
    const current = queue.shift()!  // Take the first ready module
    sorted.push(moduleMap.get(current)!)

    for (const neighbor of adjacency.get(current)!) {
      const newDegree = (inDegree.get(neighbor) || 0) - 1
      inDegree.set(neighbor, newDegree)
      if (newDegree === 0) {
        queue.push(neighbor)  // This module's last dependency is done!
      }
    }
  }
```
The main loop:
1. Take a module with 0 remaining dependencies
2. Add it to the sorted result
3. For each module that was waiting on this one, decrement their dependency count
4. If any reach 0, add them to the queue
5. Repeat until queue is empty

**Circular dependency detection:**
```typescript
  if (sorted.length !== modules.length) {
    const remaining = modules
      .filter((m) => !sorted.find((s) => s.id === m.id))
      .map((m) => m.id)
    throw new ModuleQueueError(
      `Circular dependency detected among modules: ${remaining.join(', ')}`
    )
  }
```
If not all modules made it into the sorted list, some had dependencies that could never be resolved — a circular dependency!

---

### 9.2 orchestrator.ts — The Main Loop

**File:** `src/orchestrator/orchestrator.ts`
**Purpose:** The main brain of DualForge. Runs the coder→test→validator loop for each module.

**Configuration:**
```typescript
export interface OrchestratorConfig {
  projectDir: string         // the user's project root
  spec: DualForgeSpec        // the parsed specification
  coderAgent: Agent          // the coder agent (Claude or mock)
  validatorAgent: Agent      // the validator agent (Gemini or mock)
  onLog?: (level, message) => void       // optional: callback for log messages
  onSpinnerStart?: (message) => void     // optional: callback to show spinner
  onSpinnerStop?: () => void             // optional: callback to hide spinner
}
```
The callbacks (`onLog`, `onSpinnerStart`, `onSpinnerStop`) let the CLI layer control how messages are displayed. The orchestrator doesn't need to know about chalk or ora — it just calls these callbacks.

**The `run` method — processes all modules:**

```typescript
  async run(skipApproved = false): Promise<ModuleResult[]> {
    const sortedModules = topologicalSort(this.config.spec.modules)
```
Step 1: Sort modules by dependencies.

```typescript
    if (!await this.stateManager.exists()) {
      await this.stateManager.initialize(this.config.spec)
    }
```
Step 2: Initialize state if this is a fresh run.

```typescript
    for (const mod of sortedModules) {
      if (skipApproved) {
        const modState = await this.stateManager.getModuleState(mod.id)
        if (modState.status === 'approved') {
          this.log('info', `Skipping already-approved module: ${mod.id}`)
          // ...skip...
          continue
        }
      }

      const result = await this.runModule(mod)
      results.push(result)
    }
```
Step 3: Process each module. If `skipApproved` is true (used by `resume`), skip modules that are already done.

**The `runModule` method — the coder↔validator loop:**

This is the most important function in the entire codebase. Let's walk through it step by step:

```typescript
  async runModule(module: ModuleConfig): Promise<ModuleResult> {
    let round = 1
    let approved = false
    const scores: number[] = []

    await this.stateManager.updateModule(module.id, { status: 'in_progress' })
```
Initialize: start at round 1, not approved yet, empty scores. Mark the module as in-progress.

```typescript
    while (!approved && round <= this.rules.max_iterations) {
```
**The loop condition:** Keep going until either:
- The module is approved, OR
- We've hit the maximum number of rounds (default 5)

**Step 1: Get previous feedback**
```typescript
      const feedback = round > 1
        ? await this.feedbackManager.getLatestFeedback(module.id)
        : null
```
On round 1, there's no feedback. On round 2+, grab the latest review.

**Step 2: Build the coder prompt**
```typescript
      const coderPrompt = await this.promptBuilder.buildCoderPrompt(module, round, feedback)
```
Assembles the full instruction text for Claude, including feedback if available.

**Step 3: Run the coder (Claude)**
```typescript
      this.spinnerStart(`[Claude Code] Implementing ${module.id} (Round ${round})`)
      const coderResult = await this.config.coderAgent.execute(coderPrompt, this.config.projectDir)
      this.spinnerStop()
```
Show a spinner, run Claude, hide the spinner. This is where Claude actually writes code in your project!

**Step 4: Run tests**
```typescript
      const testResult = await this.runTests(module.path)
```
Run `npm test` filtered to this module's path. Captures pass/fail counts.

**Step 5: Build the validator prompt**
```typescript
      const validatorPrompt = await this.promptBuilder.buildValidatorPrompt(module, round, testResult)
```
Assembles instructions for Gemini, including the test results.

**Step 6: Run the validator (Gemini)**
```typescript
      this.spinnerStart(`[Gemini CLI] Validating ${module.id} (Round ${round})`)
      const validatorResult = await this.config.validatorAgent.execute(validatorPrompt, this.config.projectDir)
      this.spinnerStop()
```
Gemini reads the code and writes a feedback file to `.dualforge/feedback/`.

**Step 7: Parse the feedback**
```typescript
      const review = await this.feedbackManager.getLatestFeedback(module.id)
      const score = review?.score ?? 0
      const reviewApproved = review?.status === 'APPROVED'
      scores.push(score)
```
Read the feedback file Gemini wrote, extract the score and approval status.

**Step 8: Update state**
```typescript
      await this.stateManager.updateModule(module.id, {
        status: reviewApproved && score >= this.rules.approval_threshold ? 'approved' : 'in_progress',
        rounds: round,
        scores: [...scores],
      })
```
Save progress to disk. If the score meets the threshold AND the reviewer said APPROVED, mark as approved.

**Step 9: Check if approved**
```typescript
      if (score >= this.rules.approval_threshold && reviewApproved) {
        approved = true
        this.log('success', `${module.id} approved in round ${round} (score: ${score}/10)`)
      } else {
        this.log('warn', `${module.id} needs revision (score: ${score}/10)`)
        round++  // ← GO BACK TO THE TOP OF THE LOOP with round incremented
      }
```
If approved: break out of the loop. If not: increment round and loop again (Claude gets the feedback next time).

**After the loop:**
```typescript
    if (!approved) {
      this.log('error', `${module.id} not approved after ${this.rules.max_iterations} rounds`)
      await this.stateManager.updateModule(module.id, { status: 'escalated' })
      return { moduleId: module.id, approved: false, escalated: true, ... }
    }
```
If we exhausted all rounds without approval, mark as `escalated` — this means a human needs to look at it.

**The `runTests` helper:**
```typescript
  private async runTests(modulePath: string): Promise<TestResult> {
    try {
      const result = await execa('npm', ['test', '--', `--filter=${modulePath}`], {
        cwd: this.config.projectDir,
        reject: false,
        timeout: 5 * 60 * 1000, // 5 minute timeout
      })
```
Runs `npm test -- --filter=src/core/` to only run tests for this module. Parses the output to extract pass/fail counts using regex.

---

### 9.3 orchestrator.test.ts — Tests

The orchestrator tests use **mock agents** — fake implementations of the Agent interface that don't actually run Claude or Gemini:

```typescript
const createMockAgent = (resultFn?): Agent => ({
  name: 'mock-agent',
  execute: async (prompt) => resultFn
    ? resultFn(prompt)
    : { success: true, output: 'Done', exitCode: 0, duration: 100 },
  isAvailable: async () => true,
})
```

The mock validator in tests creates actual feedback files on disk so the orchestrator can read them:
```typescript
const validatorAgent = createMockAgent(async () => {
  roundCounter++
  await writeFile(
    join(feedbackDir, `core-r${roundCounter}.md`),
    `## Score: 5/10\n## Status: NEEDS_REVISION`,
  )
  return { success: true, output: 'Review done', exitCode: 0, duration: 100 }
})
```

| Test | What It Verifies |
|------|-----------------|
| topologicalSort: modules with no deps | Alphabetical order when no dependencies |
| topologicalSort: A before B | B depends on A → A comes first |
| topologicalSort: chain A → B → C | Full dependency chain |
| topologicalSort: circular dependency | Throws error |
| topologicalSort: 3-way circular | Throws error |
| topologicalSort: non-existent dependency | Throws error |
| Orchestrator: stops after max_iterations | Escalates when rounds run out |
| Orchestrator: approves when score >= threshold | Score 9 + APPROVED → module passes |
| Orchestrator: skips approved on resume | Already-approved modules are skipped |
| Orchestrator: multi-module pipeline | Two modules processed in dependency order |

---

## 10. Module 5: commands/ — CLI Commands

Each file in this folder implements one CLI command.

### 10.1 init.ts — Setting Up a New Project

**File:** `src/commands/init.ts`
**What it does when you run `dualforge init`:**

1. Checks if `.dualforge/` already exists (won't overwrite existing setup)
2. Creates directories: `.dualforge/`, `feedback/`, `logs/`, `prompts/`
3. Copies template files to the right locations
4. Prints helpful next-steps message

```typescript
export async function init(): Promise<void> {
  const cwd = process.cwd()  // Get the current directory the user is in
  const dualforgeDir = join(cwd, '.dualforge')

  if (existsSync(dualforgeDir)) {
    logger.warn('.dualforge/ directory already exists. Skipping initialization.')
    return
  }
```
**Safety check:** Don't overwrite an existing setup.

```typescript
  const templatesDir = findTemplatesDir()
```
**`findTemplatesDir`** searches several relative paths to find where the template files are. This is needed because the file might be running from different locations (`dist/`, `src/`, etc.):

```typescript
function findTemplatesDir(): string {
  const thisDir = dirname(fileURLToPath(import.meta.url))
  const candidates = [
    join(thisDir, '..', 'templates'),
    join(thisDir, '..', '..', 'templates'),
    join(thisDir, '..', 'src', 'templates'),
    join(thisDir, 'templates'),
  ]
  for (const dir of candidates) {
    if (existsSync(dir)) return dir
  }
  return join(thisDir, '..', 'templates')
}
```
`import.meta.url` is how ES modules get "where am I?" (since `__dirname` doesn't exist in ES modules).

```typescript
  for (const file of TEMPLATE_FILES) {
    const srcPath = join(templatesDir, file.src)
    const destPath = join(dualforgeDir, file.dest)
    if (existsSync(srcPath)) {
      await copyFile(srcPath, destPath)
    } else {
      await writeFile(destPath, getDefaultTemplate(file.src), 'utf-8')
    }
  }
```
**Fallback strategy:** Try to copy from the templates directory. If the file isn't found (e.g., running in a dev environment without the templates folder), use hardcoded defaults from the `getDefaultTemplate` function.

`getDefaultTemplate` is a big `switch` statement that returns the default content of each template as a string. This ensures `dualforge init` always works, even if template files are missing.

---

### 10.2 run.ts — Running the Full Pipeline

**File:** `src/commands/run.ts`
**What it does when you run `dualforge run`:**

```typescript
export async function run(): Promise<void> {
  const cwd = process.cwd()
  const specPath = join(cwd, '.dualforge', 'spec.yaml')

  // 1. Check spec exists
  if (!existsSync(specPath)) {
    logger.error('No spec found. Run "dualforge init" first.')
    process.exit(1)
  }
```
First gate: make sure the user has initialized.

```typescript
  // 2. Check CLIs are installed
  logger.startSpinner('Checking CLI tools...')
  const cliStatus = await detectClis()
  logger.stopSpinner()

  const missingClis = formatMissingClis(cliStatus)
  if (missingClis.length > 0) {
    for (const msg of missingClis) {
      logger.error(msg)
    }
    process.exit(1)
  }
```
Second gate: make sure both `claude` and `gemini` CLIs are installed. If not, show specific install instructions.

```typescript
  // 3. Parse spec
  spec = await parseSpecFile(specPath)
```
Third step: read and validate the YAML spec.

```typescript
  // 4. Create and run orchestrator
  const orchestrator = new Orchestrator({
    projectDir: cwd,
    spec,
    coderAgent: new ClaudeAgent(),
    validatorAgent: new GeminiAgent(),
    onLog: (level, message) => logger[level](message),
    onSpinnerStart: (msg) => logger.startSpinner(msg),
    onSpinnerStop: () => logger.stopSpinner(),
  })

  const results = await orchestrator.run()
```
Wire everything together: create real Claude and Gemini agents, connect the logger's output methods, and run.

```typescript
  // 5. Print summary table
  logger.table(headers, rows)
```
After all modules are processed, print a summary showing each module's status, rounds, and final score.

---

### 10.3 status.ts — Checking Progress

**File:** `src/commands/status.ts`
**What it does:** Reads `state.json` and prints a table showing all modules with their current status.

```typescript
export async function status(): Promise<void> {
  const state = await stateManager.load()

  logger.info(`Project: ${state.project}`)
  logger.info(`Started: ${state.started_at}`)

  const headers = ['Module', 'Status', 'Rounds', 'Scores', 'Approved At']
  const rows = Object.entries(state.modules).map(([id, mod]) => [
    id,
    mod.status.toUpperCase(),
    String(mod.rounds),
    mod.scores.length > 0 ? mod.scores.map((s) => `${s}/10`).join(', ') : '-',
    mod.approved_at ? new Date(mod.approved_at).toLocaleString() : '-',
  ])

  logger.table(headers, rows)
}
```
`Object.entries(state.modules)` converts `{ core: {...}, api: {...} }` into `[['core', {...}], ['api', {...}]]` so we can iterate with both key and value.

---

### 10.4 resume.ts — Continuing After a Crash

**File:** `src/commands/resume.ts`
**What it does:** Picks up where a previous run left off. Useful if the process crashed or you stopped it.

```typescript
  const state = await stateManager.load()
  const pendingModules = Object.entries(state.modules)
    .filter(([_, mod]) => mod.status !== 'approved')
    .map(([id]) => id)

  if (pendingModules.length === 0) {
    logger.success('All modules are already approved! Nothing to resume.')
    return
  }
```
Find all modules that aren't approved yet. If all are done, there's nothing to resume.

```typescript
  const results = await orchestrator.run(true) // skipApproved = true
```
Run the orchestrator with `skipApproved = true` — this tells it to skip any module already marked as approved in state.json.

---

### 10.5 report.ts — Viewing Feedback

**File:** `src/commands/report.ts`
**What it does:** Shows all validation feedback for a specific module.

```typescript
export async function report(moduleId: string): Promise<void> {
  const reports = await feedbackManager.getAllFeedback(moduleId)

  for (const feedback of reports) {
    logger.info(`--- Round ${feedback.round} (Score: ${feedback.score}/10, Status: ${feedback.status}) ---`)
    console.log(feedback.content)
  }
}
```
Reads all feedback files for the given module (e.g., `core-r1.md`, `core-r2.md`) and prints them in order.

---

### 10.6 approve.ts — Manual Override

**File:** `src/commands/approve.ts`
**What it does:** Lets a human manually approve a module, bypassing the validator's score.

```typescript
export async function approve(moduleId: string): Promise<void> {
  const modState = await stateManager.getModuleState(moduleId)

  if (modState.status === 'approved') {
    logger.info(`Module "${moduleId}" is already approved.`)
    return
  }

  await stateManager.updateModule(moduleId, { status: 'approved' })
  logger.success(`Module "${moduleId}" manually approved.`)
}
```
Useful when the validator is being too strict or when you've manually fixed issues.

---

### 10.7 commands.test.ts — Tests

Tests the commands by running them against temporary directories:

| Test | What It Verifies |
|------|-----------------|
| init creates all files/dirs | All expected paths exist after init |
| init creates valid spec.yaml | Template contains required YAML sections |
| status reads state correctly | Module states are read and formatted |
| resume finds correct starting module | Approved modules are skipped |
| resume finds no modules when all done | All-approved case handled |
| report retrieves all feedback | Multiple rounds loaded in order |
| approve updates state | Module marked as approved in state.json |

---

## 11. Module 6: utils/ — Helper Utilities

### 11.1 logger.ts — Pretty Terminal Output

**File:** `src/utils/logger.ts`
**Purpose:** Wraps `chalk` (colors) and `ora` (spinners) into a clean API.

```typescript
export class Logger {
  private spinner: Ora | null = null
```
Tracks the currently active spinner (if any).

```typescript
  info(message: string): void {
    this.clearSpinner()       // Stop any running spinner first
    console.log(chalk.blue('ℹ'), message)  // Blue info icon
  }

  success(message: string): void {
    this.clearSpinner()
    console.log(chalk.green('✔'), message)  // Green checkmark
  }

  warn(message: string): void {
    this.clearSpinner()
    console.log(chalk.yellow('⚠'), message)  // Yellow warning
  }

  error(message: string): void {
    this.clearSpinner()
    console.log(chalk.red('✖'), message)  // Red X
  }
```
Each log method clears any active spinner before printing (otherwise the spinner animation would interfere with the text).

```typescript
  startSpinner(message: string): void {
    this.clearSpinner()
    this.spinner = ora(message).start()
  }
```
`ora` creates animated spinners like: `⠋ [Claude Code] Implementing backend-core (Round 1)`. The animation runs in the background until stopped.

```typescript
  table(headers: string[], rows: string[][]): void {
    const colWidths = headers.map((h, i) =>
      Math.max(h.length, ...rows.map((r) => (r[i] || '').length))
    )
```
**`table`** renders a formatted ASCII table. It:
1. Calculates the width of each column (widest cell wins)
2. Formats each row with padding
3. Prints headers, a separator line, then all rows

Output example:
```
 Module │ Status   │ Rounds │ Score
────────┼──────────┼────────┼──────
 core   │ APPROVED │ 2      │ 9/10
 api    │ PENDING  │ 0      │ -
```

```typescript
export const logger = new Logger()
```
**Singleton pattern:** Export a single shared instance. Every file that imports `logger` gets the same object.

---

### 11.2 cli-detector.ts — Checking if Tools Exist

**File:** `src/utils/cli-detector.ts`
**Purpose:** Checks if the `claude` and `gemini` CLI tools are installed on the user's machine.

```typescript
export async function detectClis(): Promise<CliStatus> {
  const [claude, gemini] = await Promise.all([
    checkCli('claude'),
    checkCli('gemini'),
  ])
  return { claude, gemini }
}
```
`Promise.all` runs both checks **in parallel** (at the same time) instead of one after the other. This is faster. Both checks return a boolean.

```typescript
async function checkCli(command: string): Promise<boolean> {
  try {
    await execa(command, ['--version'])
    return true
  } catch {
    return false
  }
}
```
Try running `claude --version` (or `gemini --version`). If it works, the CLI is installed. If it throws, it's not installed.

```typescript
export function formatMissingClis(status: CliStatus): string[] {
  const errors: string[] = []
  if (!status.claude) {
    errors.push('Claude Code CLI not found. Install: npm install -g @anthropic-ai/claude-code')
  }
  if (!status.gemini) {
    errors.push('Gemini CLI not found. Install: npm install -g @google/gemini-cli')
  }
  return errors
}
```
Turns the boolean status into human-readable error messages with install instructions.

---

### 11.3 utils.test.ts — Tests

```typescript
describe('formatMissingClis', () => {
  it('should return empty array when both CLIs are available', () => {
    const errors = formatMissingClis({ claude: true, gemini: true })
    expect(errors).toEqual([])
  })

  it('should return error for missing claude', () => {
    const errors = formatMissingClis({ claude: false, gemini: true })
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('Claude Code CLI not found')
  })
  // ... more tests
})
```

---

## 12. Module 7: templates/ — The Agent Prompt Templates

These files are copied into the user's project when they run `dualforge init`. They are the most important files for pipeline quality.

### 12.1 spec.template.yaml

**File:** `src/templates/spec.template.yaml`
**Purpose:** A starter project specification that users edit to describe their project.

It's a well-commented YAML file with a sample module structure:
```yaml
modules:
  - id: core
    name: Core Module
    path: src/core/
    depends_on: []
    description: "Core business logic — entities, use cases, business rules"
    deliverables:
      - "Entity definitions with TypeScript interfaces"
      - "Use case implementations"
    test_requirements:
      - "Unit test each entity"
      - "Test edge cases: empty inputs, invalid states"
```

### 12.2 config.template.yaml

**File:** `src/templates/config.template.yaml`
**Purpose:** Default pipeline configuration — timeouts, thresholds, commands.

```yaml
coder:
  command: "claude"
  flags: ["-p", "--dangerously-skip-permissions"]
  timeout: 1800000  # 30 minutes

validator:
  command: "gemini"
  flags: ["-p", "--yolo"]
  timeout: 1800000  # 30 minutes

pipeline:
  max_iterations: 5
  approval_threshold: 8
```

### 12.3 CODER.md

**File:** `src/templates/CODER.md`
**Purpose:** Instructions injected into every Claude Code invocation. This is the "system prompt" for the coder.

Key rules:
- Implement exactly what the spec says
- Write tests for everything, run them, they must pass
- When feedback comes, fix EVERY critical issue
- No `any` types in TypeScript
- Keep functions small and focused

### 12.4 VALIDATOR.md

**File:** `src/templates/VALIDATOR.md`
**Purpose:** Instructions injected into every Gemini CLI invocation. This is the "system prompt" for the validator.

Key rules:
- **Review only, don't write code**
- Score using a rubric: 30% correctness, 25% code quality, 25% tests, 20% security
- Be specific — cite file names and line numbers
- Score >= 8 with no critical issues = APPROVED
- Write feedback in a strict parseable format

---

## 13. src/index.ts — The Public API

**File:** `src/index.ts`
**Purpose:** Defines what's available when someone does `import { ... } from 'dualforge'`.

```typescript
// Types and classes from spec module
export { parseSpec, parseSpecFile, SpecParseError } from './spec/spec-parser.js'
export type { DualForgeSpec, ModuleConfig, ValidationRules, ModuleStatus } from './spec/spec-types.js'

// Types and classes from state module
export { StateManager } from './state/state-manager.js'
export type { PipelineState, ModuleState } from './state/state-manager.js'
export { FeedbackManager } from './state/feedback-manager.js'
export type { FeedbackReport } from './state/feedback-manager.js'

// Types and classes from agents module
export type { Agent, AgentResult } from './agents/base-agent.js'
export { ClaudeAgent } from './agents/claude-agent.js'
export { GeminiAgent } from './agents/gemini-agent.js'
export { PromptBuilder } from './agents/prompt-builder.js'
export type { TestResult } from './agents/prompt-builder.js'

// Types and classes from orchestrator module
export { Orchestrator } from './orchestrator/orchestrator.js'
export type { OrchestratorConfig, ModuleResult } from './orchestrator/orchestrator.js'
export { topologicalSort } from './orchestrator/module-queue.js'
```

Notice `export type { ... }` vs `export { ... }`:
- `export type` only exports the TypeScript type (erased at runtime, zero code)
- `export` exports actual code (classes, functions) that exists at runtime

---

## 14. How Everything Connects (The Full Call Chain)

Here is the exact sequence of function calls when a user runs `dualforge run`:

```
USER TYPES: dualforge run

1. bin/dualforge.ts
   └── Commander parses "run" command
       └── Calls run() from src/commands/run.ts

2. src/commands/run.ts :: run()
   ├── existsSync('.dualforge/spec.yaml')     ← Check spec exists
   ├── detectClis()                            ← Check claude + gemini installed
   │   └── src/utils/cli-detector.ts
   │       ├── execa('claude', ['--version'])
   │       └── execa('gemini', ['--version'])
   ├── parseSpecFile('.dualforge/spec.yaml')   ← Parse specification
   │   └── src/spec/spec-parser.ts
   │       ├── yaml.parse(content)             ← YAML → JavaScript object
   │       ├── validateProject()               ← Check required fields
   │       ├── validateStack()
   │       ├── validateArchitecture()
   │       ├── validateModules()               ← Check all modules
   │       ├── validateModuleDependencies()     ← All deps exist?
   │       ├── detectCircularDependencies()     ← DFS cycle detection
   │       └── validateValidationRules()        ← Use defaults if missing
   ├── new Orchestrator({...})                 ← Create the brain
   │   ├── new StateManager(projectDir)
   │   ├── new FeedbackManager(projectDir)
   │   └── new PromptBuilder(projectDir)
   └── orchestrator.run()                      ← START THE PIPELINE

3. src/orchestrator/orchestrator.ts :: run()
   ├── topologicalSort(modules)                ← Sort by dependencies
   │   └── src/orchestrator/module-queue.ts    ← Kahn's algorithm
   ├── stateManager.initialize(spec)           ← Create state.json
   └── FOR EACH MODULE:
       └── runModule(module)

4. src/orchestrator/orchestrator.ts :: runModule()
   └── WHILE not approved AND round <= max:
       │
       ├── feedbackManager.getLatestFeedback() ← Get previous review (round 2+)
       │   └── src/state/feedback-manager.ts
       │       └── Reads .dualforge/feedback/{id}-r{N}.md
       │
       ├── promptBuilder.buildCoderPrompt()    ← Assemble coder instructions
       │   └── src/agents/prompt-builder.ts
       │       ├── loadTemplate('CODER.md')    ← Load custom template
       │       └── Combine: template + module spec + feedback
       │
       ├── coderAgent.execute(prompt, dir)     ← RUN CLAUDE CODE
       │   └── src/agents/claude-agent.ts
       │       └── execa('claude', ['-p', prompt, '--dangerously-skip-permissions'])
       │           ← Claude writes code files in your project!
       │
       ├── runTests(module.path)               ← RUN TESTS
       │   └── execa('npm', ['test', '--', '--filter=...'])
       │
       ├── promptBuilder.buildValidatorPrompt()← Assemble validator instructions
       │   └── src/agents/prompt-builder.ts
       │       └── Combine: template + module spec + test results
       │
       ├── validatorAgent.execute(prompt, dir) ← RUN GEMINI CLI
       │   └── src/agents/gemini-agent.ts
       │       └── execa('gemini', ['-p', prompt, '--yolo'])
       │           ← Gemini reads code, writes feedback to .dualforge/feedback/
       │
       ├── feedbackManager.getLatestFeedback() ← Parse Gemini's review
       │   └── extractScore()                  ← Regex: "## Score: 7/10" → 7
       │   └── extractStatus()                 ← Regex: "Status: APPROVED" → APPROVED
       │
       ├── stateManager.updateModule()         ← Save progress
       │   └── Writes to .dualforge/state.json
       │
       └── IF score >= 8 AND APPROVED:
           └── BREAK (module done!)
           ELSE:
           └── round++ (go back to top of loop)

5. Back in run.ts:
   └── Print summary table with logger.table()
```

---

## 15. Glossary of Key Terms

| Term | Meaning |
|------|---------|
| **Agent** | An AI CLI tool (Claude Code or Gemini CLI) that can execute prompts |
| **Coder** | The agent that writes code (Claude Code) |
| **Validator** | The agent that reviews code (Gemini CLI) |
| **Module** | A unit of work defined in spec.yaml (e.g., "core", "api") |
| **Round** | One cycle of coder→test→validator |
| **Spec** | The YAML file describing what to build |
| **Feedback** | The validator's review, written as a markdown file |
| **Score** | 1-10 rating from the validator |
| **Approval Threshold** | Minimum score to pass (default 8/10) |
| **Escalated** | Module that wasn't approved after max rounds — needs human review |
| **Topological Sort** | Algorithm to order modules so dependencies come first |
| **DFS** | Depth-First Search — algorithm to detect circular dependencies |
| **Interface** | TypeScript contract saying "any object with these methods/properties" |
| **execa** | npm package for running shell commands from JavaScript |
| **Commander** | npm package for building CLI tools with commands and arguments |
| **ora** | npm package for terminal spinners |
| **chalk** | npm package for colored terminal text |
| **YAML** | Human-readable file format (like JSON but with indentation instead of braces) |
| **ESM** | ES Modules — modern JavaScript import/export system |
| **tsup** | Build tool that bundles TypeScript into distributable JavaScript |
| **vitest** | Fast test runner for TypeScript projects |
| **Singleton** | Design pattern: one shared instance of a class (like `logger`) |
| **Strategy Pattern** | Design pattern: define an interface, swap implementations (Agent → ClaudeAgent or MockAgent) |
| **Shebang** | `#!/usr/bin/env node` — tells Unix "run this file with Node.js" |
| **Regex** | Regular Expression — pattern matching for text (used to extract scores from feedback) |
| **Promise** | JavaScript's way of handling asynchronous operations (things that take time) |
| **async/await** | Syntactic sugar for Promises — makes async code look synchronous |

---

*This guide covers all 34 files in the DualForge codebase. Total: 62 tests across 6 test files, 6 CLI commands, 2 AI agent wrappers, 4 template files, and 1 orchestrator loop that ties it all together.*
