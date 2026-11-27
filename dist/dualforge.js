#!/usr/bin/env node

// bin/dualforge.ts
import "dotenv/config";
import { Command } from "commander";

// src/commands/init.ts
import { mkdir, copyFile, writeFile } from "fs/promises";
import { existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

// src/utils/logger.ts
import chalk from "chalk";
import ora from "ora";
var Logger = class {
  spinner = null;
  info(message) {
    this.clearSpinner();
    console.log(chalk.blue("\u2139"), message);
  }
  success(message) {
    this.clearSpinner();
    console.log(chalk.green("\u2714"), message);
  }
  warn(message) {
    this.clearSpinner();
    console.log(chalk.yellow("\u26A0"), message);
  }
  error(message) {
    this.clearSpinner();
    console.log(chalk.red("\u2716"), message);
  }
  startSpinner(message) {
    this.clearSpinner();
    this.spinner = ora(message).start();
  }
  stopSpinner(message) {
    if (this.spinner) {
      if (message) {
        this.spinner.succeed(message);
      } else {
        this.spinner.stop();
      }
      this.spinner = null;
    }
  }
  failSpinner(message) {
    if (this.spinner) {
      this.spinner.fail(message);
      this.spinner = null;
    }
  }
  table(headers, rows) {
    const colWidths = headers.map(
      (h, i) => Math.max(h.length, ...rows.map((r) => (r[i] || "").length))
    );
    const separator = colWidths.map((w) => "\u2500".repeat(w + 2)).join("\u253C");
    const formatRow = (row) => row.map((cell, i) => ` ${(cell || "").padEnd(colWidths[i])} `).join("\u2502");
    console.log(chalk.bold(formatRow(headers)));
    console.log(separator);
    for (const row of rows) {
      console.log(formatRow(row));
    }
  }
  clearSpinner() {
    if (this.spinner) {
      this.spinner.stop();
      this.spinner = null;
    }
  }
};
var logger = new Logger();

// src/commands/init.ts
var TEMPLATE_FILES = [
  { src: "spec.template.yaml", dest: "spec.yaml" },
  { src: "config.template.yaml", dest: "config.yaml" }
];
var PROMPT_FILES = [
  { src: "CODER.md", dest: "CODER.md" },
  { src: "VALIDATOR.md", dest: "VALIDATOR.md" }
];
async function init() {
  const cwd = process.cwd();
  const dualforgeDir = join(cwd, ".dualforge");
  if (existsSync(dualforgeDir)) {
    logger.warn(".dualforge/ directory already exists. Skipping initialization.");
    return;
  }
  const dirs = [
    dualforgeDir,
    join(dualforgeDir, "feedback"),
    join(dualforgeDir, "logs"),
    join(dualforgeDir, "prompts")
  ];
  for (const dir of dirs) {
    await mkdir(dir, { recursive: true });
  }
  const templatesDir = findTemplatesDir();
  for (const file of TEMPLATE_FILES) {
    const srcPath = join(templatesDir, file.src);
    const destPath = join(dualforgeDir, file.dest);
    if (existsSync(srcPath)) {
      await copyFile(srcPath, destPath);
    } else {
      await writeFile(destPath, getDefaultTemplate(file.src), "utf-8");
    }
  }
  for (const file of PROMPT_FILES) {
    const srcPath = join(templatesDir, file.src);
    const destPath = join(dualforgeDir, "prompts", file.dest);
    if (existsSync(srcPath)) {
      await copyFile(srcPath, destPath);
    } else {
      await writeFile(destPath, getDefaultTemplate(file.src), "utf-8");
    }
  }
  logger.success("DualForge initialized!");
  logger.info("Created .dualforge/ directory with:");
  logger.info("  - spec.yaml          (edit this to describe your project)");
  logger.info("  - config.yaml        (pipeline settings)");
  logger.info("  - prompts/CODER.md   (coder agent instructions)");
  logger.info("  - prompts/VALIDATOR.md (validator agent instructions)");
  logger.info("  - feedback/          (validation reports)");
  logger.info("  - logs/              (agent logs)");
  logger.info("");
  logger.info("Next: Edit .dualforge/spec.yaml to describe your project, then run: dualforge run");
}
function findTemplatesDir() {
  const thisDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(thisDir, "..", "templates"),
    join(thisDir, "..", "..", "templates"),
    join(thisDir, "..", "src", "templates"),
    join(thisDir, "templates")
  ];
  for (const dir of candidates) {
    if (existsSync(dir)) {
      return dir;
    }
  }
  return join(thisDir, "..", "templates");
}
function getDefaultTemplate(filename) {
  switch (filename) {
    case "spec.template.yaml":
      return `# DualForge Project Specification
# Edit this file to describe your project

project:
  name: my-project
  description: "Describe your project here"
  version: "1.0.0"

stack:
  language: TypeScript
  runtime: "Node.js 20"
  framework: ""
  testing: vitest

architecture:
  pattern: clean-architecture
  description: "Describe your architecture"

modules:
  - id: core
    name: Core Module
    path: src/core/
    depends_on: []
    description: "Core business logic"
    deliverables:
      - "Entity definitions"
      - "Use cases"
    test_requirements:
      - "Unit test each entity"
      - "Test use case logic"

validation_rules:
  max_iterations: 5
  approval_threshold: 8
  required_checks:
    - tests_pass
    - no_critical_issues
`;
    case "config.template.yaml":
      return `# DualForge Pipeline Configuration

coder:
  agent: huggingface
  model: ""
  timeout: 120000
  retries: 3

validator:
  agent: gemini
  command: "gemini"
  flags: ["-p", "--yolo"]
  timeout: 1800000  # 30 minutes

pipeline:
  max_iterations: 5
  approval_threshold: 8
  test_command: "npm test"
  auto_resume: true
`;
    case "CODER.md":
      return `# DualForge Coder Agent Instructions

You are the **Coder** agent in a DualForge pipeline. Your job is to implement code modules according to a specification.

## Rules
1. Implement EXACTLY what the spec says \u2014 no more, no less.
2. Write tests for everything. Run them. They must ALL pass.
3. When you get feedback from the Validator, fix EVERY issue \u2014 don't skip any.
4. Write clean TypeScript. No \`any\` types. Handle errors properly.
5. Create files in the exact paths the spec defines.
6. Use meaningful variable names and keep functions small.
7. Add error handling at system boundaries.

## Process
1. Read the module spec carefully.
2. Create all required files.
3. Write comprehensive tests.
4. Run tests and fix any failures.
5. If this is round 2+, address ALL feedback from the Validator.
`;
    case "VALIDATOR.md":
      return `# DualForge Validator Agent Instructions

You are the **Validator** agent in a DualForge pipeline. Your job is to review code, NOT write it.

## Scoring Rubric (1-10)
- **Correctness (30%)**: Does the code match the spec? Are all deliverables present?
- **Code Quality (25%)**: TypeScript quality, no \`any\`, clean architecture, error handling.
- **Tests (25%)**: Are tests meaningful? Good coverage? Not trivially passing?
- **Security (20%)**: Input validation, no injection risks, safe error messages.

## Rules
1. Read ALL files in the module path.
2. Check every deliverable against the spec.
3. Verify tests are real (not just \`expect(true).toBe(true)\`).
4. Be specific in feedback \u2014 file names, line numbers, concrete suggestions.
5. Score >= 8 with no critical issues = APPROVED.
6. Write your review to the feedback file in the exact format specified.

## Output Format
Write to \`.dualforge/feedback/{module-id}-r{round}.md\`:

\`\`\`
# Validation Report: {module-id} \u2014 Round {round}
## Score: X/10
## Status: APPROVED | NEEDS_REVISION
## Issues Found
### Critical (must fix)
- description
### Improvements (should fix)
- description
## What Was Done Well
- description
## Instructions For Next Round
- specific steps
\`\`\`
`;
    default:
      return "";
  }
}

// src/commands/run.ts
import { join as join7 } from "path";
import { existsSync as existsSync7 } from "fs";

// src/spec/spec-parser.ts
import { readFile } from "fs/promises";
import { parse as parseYaml } from "yaml";
var SpecParseError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "SpecParseError";
  }
};
async function parseSpecFile(filePath) {
  const content = await readFile(filePath, "utf-8");
  return parseSpec(content);
}
function parseSpec(yamlContent) {
  const raw = parseYaml(yamlContent);
  if (!raw || typeof raw !== "object") {
    throw new SpecParseError("Spec file is empty or not a valid YAML object");
  }
  validateProject(raw);
  validateStack(raw);
  validateArchitecture(raw);
  const modules = validateModules(raw);
  validateModuleDependencies(modules);
  detectCircularDependencies(modules);
  const validationRules = validateValidationRules(raw);
  return {
    project: raw.project,
    stack: raw.stack,
    architecture: raw.architecture,
    modules,
    validation_rules: validationRules
  };
}
function validateProject(raw) {
  if (!raw.project || typeof raw.project !== "object") {
    throw new SpecParseError("Missing required field: project");
  }
  const project = raw.project;
  for (const field of ["name", "description", "version"]) {
    if (!project[field] || typeof project[field] !== "string") {
      throw new SpecParseError(`Missing required field: project.${field}`);
    }
  }
}
function validateStack(raw) {
  if (!raw.stack || typeof raw.stack !== "object") {
    throw new SpecParseError("Missing required field: stack");
  }
  const stack = raw.stack;
  for (const field of ["language", "runtime"]) {
    if (!stack[field] || typeof stack[field] !== "string") {
      throw new SpecParseError(`Missing required field: stack.${field}`);
    }
  }
}
function validateArchitecture(raw) {
  if (!raw.architecture || typeof raw.architecture !== "object") {
    throw new SpecParseError("Missing required field: architecture");
  }
  const arch = raw.architecture;
  if (!arch.pattern || typeof arch.pattern !== "string") {
    throw new SpecParseError("Missing required field: architecture.pattern");
  }
}
function validateModules(raw) {
  if (!raw.modules || !Array.isArray(raw.modules)) {
    throw new SpecParseError("Missing required field: modules (must be an array)");
  }
  if (raw.modules.length === 0) {
    throw new SpecParseError("modules array must not be empty");
  }
  const ids = /* @__PURE__ */ new Set();
  return raw.modules.map((mod, index) => {
    if (!mod || typeof mod !== "object") {
      throw new SpecParseError(`modules[${index}] is not a valid object`);
    }
    const m = mod;
    const requiredStrings = ["id", "name", "path", "description"];
    for (const field of requiredStrings) {
      if (!m[field] || typeof m[field] !== "string") {
        throw new SpecParseError(`Missing required field: modules[${index}].${field}`);
      }
    }
    const id = m.id;
    if (ids.has(id)) {
      throw new SpecParseError(`Duplicate module id: "${id}"`);
    }
    ids.add(id);
    const requiredArrays = ["depends_on", "deliverables", "test_requirements"];
    for (const field of requiredArrays) {
      if (!Array.isArray(m[field])) {
        throw new SpecParseError(`Missing required field: modules[${index}].${field} (must be an array)`);
      }
    }
    return {
      id,
      name: m.name,
      path: m.path,
      depends_on: m.depends_on,
      description: m.description,
      deliverables: m.deliverables,
      test_requirements: m.test_requirements
    };
  });
}
function validateModuleDependencies(modules) {
  const ids = new Set(modules.map((m) => m.id));
  for (const mod of modules) {
    for (const dep of mod.depends_on) {
      if (!ids.has(dep)) {
        throw new SpecParseError(
          `Module "${mod.id}" depends on "${dep}", which does not exist`
        );
      }
    }
  }
}
function detectCircularDependencies(modules) {
  const graph = /* @__PURE__ */ new Map();
  for (const mod of modules) {
    graph.set(mod.id, mod.depends_on);
  }
  const visited = /* @__PURE__ */ new Set();
  const inStack = /* @__PURE__ */ new Set();
  const path = [];
  function dfs(nodeId) {
    if (inStack.has(nodeId)) {
      const cycleStart = path.indexOf(nodeId);
      const cycle = path.slice(cycleStart).concat(nodeId);
      throw new SpecParseError(
        `Circular dependency detected: ${cycle.join(" \u2192 ")}`
      );
    }
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    inStack.add(nodeId);
    path.push(nodeId);
    const deps = graph.get(nodeId) || [];
    for (const dep of deps) {
      dfs(dep);
    }
    path.pop();
    inStack.delete(nodeId);
  }
  for (const mod of modules) {
    dfs(mod.id);
  }
}
function validateValidationRules(raw) {
  const defaults = {
    max_iterations: 5,
    approval_threshold: 8,
    required_checks: ["tests_pass", "no_critical_issues"]
  };
  if (!raw.validation_rules || typeof raw.validation_rules !== "object") {
    return defaults;
  }
  const rules = raw.validation_rules;
  return {
    max_iterations: typeof rules.max_iterations === "number" ? rules.max_iterations : defaults.max_iterations,
    approval_threshold: typeof rules.approval_threshold === "number" ? rules.approval_threshold : defaults.approval_threshold,
    required_checks: Array.isArray(rules.required_checks) ? rules.required_checks : defaults.required_checks
  };
}

// src/orchestrator/orchestrator.ts
import { execa as execa2 } from "execa";
import { existsSync as existsSync5 } from "fs";
import { join as join5 } from "path";

// src/agents/prompt-builder.ts
import { readFile as readFile2 } from "fs/promises";
import { existsSync as existsSync2 } from "fs";
import { join as join2 } from "path";
var PromptBuilder = class {
  baseDir;
  constructor(baseDir) {
    this.baseDir = baseDir;
  }
  async buildCoderPrompt(module, round, feedback) {
    const template = await this.loadTemplate("CODER.md");
    const parts = [];
    if (template) {
      parts.push(template);
      parts.push("");
    } else {
      parts.push("You are the Coder agent in DualForge. Your job is to implement a module.");
      parts.push("");
    }
    parts.push(`## Module: ${module.id}`);
    parts.push(`Description: ${module.description}`);
    parts.push(`Path: ${module.path}`);
    parts.push("");
    parts.push("## Deliverables");
    for (const d of module.deliverables) {
      parts.push(`- ${d}`);
    }
    parts.push("");
    parts.push("## Test Requirements");
    for (const t of module.test_requirements) {
      parts.push(`- ${t}`);
    }
    parts.push("");
    parts.push("## Instructions");
    parts.push(`1. Create all files in ${module.path}`);
    parts.push(`2. Write tests in ${module.path}__tests__/`);
    parts.push(`3. Run tests with: npm test -- --filter=${module.path}`);
    parts.push("4. Ensure ALL tests pass before finishing");
    if (round > 1 && feedback) {
      parts.push("");
      parts.push(`## Feedback From Validator (Round ${feedback.round}, Score: ${feedback.score}/10)`);
      parts.push(feedback.content);
      parts.push("");
      parts.push("FIX ALL CRITICAL ISSUES. Re-run tests.");
    }
    return parts.join("\n");
  }
  async buildValidatorPrompt(module, round, testResult) {
    const template = await this.loadTemplate("VALIDATOR.md");
    const parts = [];
    if (template) {
      parts.push(template);
      parts.push("");
    } else {
      parts.push("You are the Validator agent in DualForge. Review the code written by the Coder.");
      parts.push("");
    }
    parts.push(`## Module: ${module.id}`);
    parts.push(`Description: ${module.description}`);
    parts.push(`Path: ${module.path}`);
    parts.push("");
    parts.push("## What Was Required (from spec)");
    for (const d of module.deliverables) {
      parts.push(`- ${d}`);
    }
    parts.push("");
    if (testResult) {
      parts.push("## Test Results");
      parts.push(`${testResult.testsPassed}/${testResult.testsRun} tests passed`);
      if (testResult.coverage) {
        parts.push(`Coverage: ${testResult.coverage}`);
      }
      if (!testResult.passed) {
        parts.push("");
        parts.push("### Test Output");
        parts.push("```");
        parts.push(testResult.output);
        parts.push("```");
      }
      parts.push("");
    }
    parts.push("## Your Job");
    parts.push(`1. Read ALL files in ${module.path}`);
    parts.push("2. Check: Does the code fulfill the spec requirements?");
    parts.push("3. Check: Are tests meaningful (not trivially passing)?");
    parts.push("4. Check: TypeScript quality, error handling, security");
    parts.push("5. Score 1-10");
    parts.push(`6. Write your review to .dualforge/feedback/${module.id}-r${round}.md`);
    parts.push("");
    parts.push("## Output Format (write this EXACTLY)");
    parts.push(`# Validation Report: ${module.id} \u2014 Round ${round}`);
    parts.push("## Score: X/10");
    parts.push("## Status: APPROVED | NEEDS_REVISION");
    parts.push("## Issues Found");
    parts.push("### Critical (must fix)");
    parts.push("- description");
    parts.push("### Improvements (should fix)");
    parts.push("- description");
    parts.push("## What Was Done Well");
    parts.push("- description");
    parts.push("## Instructions For Next Round");
    parts.push("- specific steps");
    return parts.join("\n");
  }
  async loadTemplate(filename) {
    const templatePath = join2(this.baseDir, ".dualforge", "prompts", filename);
    if (!existsSync2(templatePath)) {
      return null;
    }
    return readFile2(templatePath, "utf-8");
  }
};

// src/state/feedback-manager.ts
import { readFile as readFile3, writeFile as writeFile2, mkdir as mkdir2, readdir, rename } from "fs/promises";
import { existsSync as existsSync3 } from "fs";
import { join as join3 } from "path";
var FeedbackManager = class {
  feedbackDir;
  constructor(baseDir) {
    this.feedbackDir = join3(baseDir, ".dualforge", "feedback");
  }
  async ensureDir() {
    if (!existsSync3(this.feedbackDir)) {
      await mkdir2(this.feedbackDir, { recursive: true });
    }
  }
  getFeedbackPath(moduleId, round) {
    return join3(this.feedbackDir, `${moduleId}-r${round}.md`);
  }
  async writeFeedback(moduleId, round, content) {
    await this.ensureDir();
    const filePath = this.getFeedbackPath(moduleId, round);
    const temp = `${filePath}.${process.pid}.tmp`;
    await writeFile2(temp, content, "utf-8");
    await rename(temp, filePath);
    return filePath;
  }
  async readFeedback(moduleId, round) {
    const filePath = this.getFeedbackPath(moduleId, round);
    if (!existsSync3(filePath)) {
      return null;
    }
    return readFile3(filePath, "utf-8");
  }
  async getLatestFeedback(moduleId) {
    await this.ensureDir();
    const files = await readdir(this.feedbackDir);
    const moduleFiles = files.filter((f) => f.startsWith(`${moduleId}-r`) && f.endsWith(".md")).sort((a, b) => this.extractRound(a) - this.extractRound(b));
    if (moduleFiles.length === 0) return null;
    const latestFile = moduleFiles[moduleFiles.length - 1];
    const round = this.extractRound(latestFile);
    const content = await readFile3(join3(this.feedbackDir, latestFile), "utf-8");
    return this.parseFeedback(moduleId, round, content);
  }
  async getAllFeedback(moduleId) {
    await this.ensureDir();
    const files = await readdir(this.feedbackDir);
    const moduleFiles = files.filter((f) => f.startsWith(`${moduleId}-r`) && f.endsWith(".md")).sort();
    const reports = [];
    for (const file of moduleFiles) {
      const round = this.extractRound(file);
      const content = await readFile3(join3(this.feedbackDir, file), "utf-8");
      reports.push(this.parseFeedback(moduleId, round, content));
    }
    return reports;
  }
  parseFeedback(moduleId, round, content) {
    const score = this.extractScore(content);
    const status2 = this.extractStatus(content);
    return {
      moduleId,
      round,
      score,
      status: status2,
      content,
      valid: score >= 0 && score <= 10 && /Status:\s*(APPROVED|NEEDS_REVISION)/i.test(content)
    };
  }
  extractScore(content) {
    const scoreMatch = content.match(/##\s*Score:\s*(\d+)\s*\/\s*10/i);
    if (scoreMatch) {
      return parseInt(scoreMatch[1], 10);
    }
    const altMatch = content.match(/Score:\s*(\d+)\s*\/\s*10/i);
    if (altMatch) {
      return parseInt(altMatch[1], 10);
    }
    return 0;
  }
  extractStatus(content) {
    if (/Status:\s*APPROVED/i.test(content)) {
      return "APPROVED";
    }
    return "NEEDS_REVISION";
  }
  extractRound(filename) {
    const match = filename.match(/-r(\d+)\.md$/);
    return match ? parseInt(match[1], 10) : 0;
  }
};

// src/state/state-manager.ts
import { readFile as readFile4, writeFile as writeFile3, mkdir as mkdir3, rename as rename2, copyFile as copyFile2 } from "fs/promises";
import { existsSync as existsSync4 } from "fs";
import { join as join4, dirname as dirname2 } from "path";
var StateManager = class {
  statePath;
  constructor(baseDir) {
    this.statePath = join4(baseDir, ".dualforge", "state.json");
  }
  async initialize(spec) {
    const modules = {};
    for (const mod of spec.modules) {
      modules[mod.id] = {
        status: "pending",
        rounds: 0,
        scores: [],
        approved_at: null,
        failure_reason: null
      };
    }
    const state = {
      project: spec.project.name,
      started_at: (/* @__PURE__ */ new Date()).toISOString(),
      current_module: null,
      current_round: 0,
      modules,
      status: "running",
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    await this.save(state);
    return state;
  }
  async load() {
    const content = await readFile4(this.statePath, "utf-8");
    const state = JSON.parse(content);
    this.validate(state);
    return state;
  }
  async save(state) {
    const dir = dirname2(this.statePath);
    if (!existsSync4(dir)) {
      await mkdir3(dir, { recursive: true });
    }
    const backup = `${this.statePath}.bak`;
    if (existsSync4(this.statePath)) await copyFile2(this.statePath, backup);
    const temp = `${this.statePath}.${process.pid}.tmp`;
    state.updated_at = (/* @__PURE__ */ new Date()).toISOString();
    await writeFile3(temp, JSON.stringify(state, null, 2), "utf-8");
    await rename2(temp, this.statePath);
  }
  async exists() {
    return existsSync4(this.statePath);
  }
  async updateModule(moduleId, updates) {
    const state = await this.load();
    if (!state.modules[moduleId]) {
      throw new Error(`Module "${moduleId}" not found in state`);
    }
    state.modules[moduleId] = { ...state.modules[moduleId], ...updates };
    if (updates.status === "approved") {
      state.modules[moduleId].approved_at = (/* @__PURE__ */ new Date()).toISOString();
    }
    await this.save(state);
    return state;
  }
  async setCurrentModule(moduleId, round) {
    const state = await this.load();
    state.current_module = moduleId;
    state.current_round = round;
    await this.save(state);
    return state;
  }
  async getModuleState(moduleId) {
    const state = await this.load();
    if (!state.modules[moduleId]) {
      throw new Error(`Module "${moduleId}" not found in state`);
    }
    return state.modules[moduleId];
  }
  validate(state) {
    if (!state || typeof state.project !== "string" || !state.modules || typeof state.modules !== "object") {
      throw new Error("Invalid DualForge state: expected project and modules");
    }
    for (const [id, mod] of Object.entries(state.modules)) {
      if (!["pending", "in_progress", "approved", "failed", "escalated"].includes(mod.status) || !Number.isInteger(mod.rounds)) {
        throw new Error(`Invalid state for module "${id}"`);
      }
    }
  }
};

// src/orchestrator/module-queue.ts
var ModuleQueueError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ModuleQueueError";
  }
};
function topologicalSort(modules) {
  const moduleMap = /* @__PURE__ */ new Map();
  const inDegree = /* @__PURE__ */ new Map();
  const adjacency = /* @__PURE__ */ new Map();
  for (const mod of modules) {
    moduleMap.set(mod.id, mod);
    inDegree.set(mod.id, 0);
    adjacency.set(mod.id, []);
  }
  for (const mod of modules) {
    for (const dep of mod.depends_on) {
      if (!moduleMap.has(dep)) {
        throw new ModuleQueueError(
          `Module "${mod.id}" depends on "${dep}", which does not exist`
        );
      }
      adjacency.get(dep).push(mod.id);
      inDegree.set(mod.id, (inDegree.get(mod.id) || 0) + 1);
    }
  }
  const queue = [];
  for (const [id, degree] of inDegree) {
    if (degree === 0) {
      queue.push(id);
    }
  }
  const sorted = [];
  while (queue.length > 0) {
    queue.sort();
    const current = queue.shift();
    sorted.push(moduleMap.get(current));
    for (const neighbor of adjacency.get(current)) {
      const newDegree = (inDegree.get(neighbor) || 0) - 1;
      inDegree.set(neighbor, newDegree);
      if (newDegree === 0) {
        queue.push(neighbor);
      }
    }
  }
  if (sorted.length !== modules.length) {
    const remaining = modules.filter((m) => !sorted.find((s) => s.id === m.id)).map((m) => m.id);
    throw new ModuleQueueError(
      `Circular dependency detected among modules: ${remaining.join(", ")}`
    );
  }
  return sorted;
}

// src/orchestrator/quality-gates.ts
import { execa } from "execa";
import { basename } from "path";
var DEFAULT_TIMEOUT = 5 * 60 * 1e3;
async function runQualityGates(rules, cwd) {
  const commands = {
    tests_pass: rules.test_command,
    unit_tests: rules.test_command,
    typecheck: rules.typecheck_command,
    lint: rules.lint_command,
    security: rules.security_command,
    dependency_audit: rules.security_command
  };
  const results = [];
  for (const name of rules.required_checks) {
    if (name === "no_critical_issues") continue;
    const command = commands[name];
    if (!command) {
      if (name === "tests_pass" || name === "unit_tests") continue;
      results.push({ name, passed: false, duration: 0, output: "", error: `No command configured for required check: ${name}` });
      continue;
    }
    const executable = basename(command.trim().split(/\s+/)[0]);
    if (rules.allowed_commands && !rules.allowed_commands.includes(executable)) {
      results.push({ name, passed: false, duration: 0, output: "", error: `Command is not allowlisted: ${executable}` });
      continue;
    }
    const started = Date.now();
    try {
      const result = await execaCommandSafe(command, cwd, rules.execution_timeout ?? DEFAULT_TIMEOUT);
      results.push({ name, passed: result.exitCode === 0, duration: Date.now() - started, output: limitOutput(result.stdout + (result.stderr ? `
${result.stderr}` : "")) });
    } catch (error) {
      results.push({ name, passed: false, duration: Date.now() - started, output: "", error: error instanceof Error ? error.message : "Quality gate failed" });
    }
  }
  return results;
}
async function execaCommandSafe(command, cwd, timeout) {
  const [file, ...args] = command.trim().split(/\s+/);
  return execa(file, args, { cwd, timeout, reject: false });
}
function limitOutput(output) {
  return output.length > 2e4 ? `${output.slice(0, 2e4)}
[output truncated]` : output;
}

// src/orchestrator/orchestrator.ts
var Orchestrator = class {
  config;
  stateManager;
  feedbackManager;
  promptBuilder;
  rules;
  constructor(config) {
    this.config = config;
    this.stateManager = new StateManager(config.projectDir);
    this.feedbackManager = new FeedbackManager(config.projectDir);
    this.promptBuilder = new PromptBuilder(config.projectDir);
    this.rules = config.spec.validation_rules;
  }
  log(level, message) {
    this.config.onLog?.(level, message);
  }
  spinnerStart(message) {
    this.config.onSpinnerStart?.(message);
  }
  spinnerStop() {
    this.config.onSpinnerStop?.();
  }
  async run(skipApproved = false) {
    const sortedModules = topologicalSort(this.config.spec.modules);
    const results = [];
    if (!await this.stateManager.exists()) {
      await this.stateManager.initialize(this.config.spec);
    }
    for (const mod of sortedModules) {
      const state = await this.stateManager.load();
      const blockedDependency = mod.depends_on.find((dep) => state.modules[dep]?.status !== "approved");
      if (blockedDependency) {
        const reason = `Dependency "${blockedDependency}" is not approved`;
        await this.stateManager.updateModule(mod.id, { status: "failed", failure_reason: reason });
        results.push({ moduleId: mod.id, approved: false, escalated: false, rounds: 0, finalScore: 0, blockedReason: reason });
        this.log("error", `${mod.id} blocked: ${reason}`);
        continue;
      }
      if (skipApproved) {
        const modState = await this.stateManager.getModuleState(mod.id);
        if (modState.status === "approved") {
          this.log("info", `Skipping already-approved module: ${mod.id}`);
          results.push({
            moduleId: mod.id,
            approved: true,
            escalated: false,
            rounds: modState.rounds,
            finalScore: modState.scores[modState.scores.length - 1] ?? 0
          });
          continue;
        }
      }
      const result = await this.runModule(mod);
      results.push(result);
      if (result.escalated) {
        this.log("warn", `Module ${mod.id} was escalated. Continuing to next module.`);
      }
    }
    return results;
  }
  async runModule(module) {
    const prior = await this.stateManager.getModuleState(module.id);
    let round = prior.status === "in_progress" ? Math.max(1, prior.rounds + 1) : 1;
    let approved = false;
    const scores = [];
    await this.stateManager.updateModule(module.id, { status: "in_progress" });
    while (!approved && round <= this.rules.max_iterations) {
      await this.stateManager.setCurrentModule(module.id, round);
      const feedback = round > 1 ? await this.feedbackManager.getLatestFeedback(module.id) : null;
      const coderPrompt = await this.promptBuilder.buildCoderPrompt(module, round, feedback);
      this.spinnerStart(`[${this.config.coderAgent.name}] Implementing ${module.id} (Round ${round})`);
      const coderResult = await this.config.coderAgent.execute(coderPrompt, this.config.projectDir);
      this.spinnerStop();
      if (!coderResult.success) {
        this.log("error", `Coder failed for ${module.id} (Round ${round}): ${coderResult.output.slice(0, 200)}`);
        await this.stateManager.updateModule(module.id, { status: "failed", rounds: round, failure_reason: "Coding agent failed" });
        return { moduleId: module.id, approved: false, escalated: false, rounds: round, finalScore: 0 };
      }
      const testResult = await this.runTests(module.path);
      const qualityGates = await runQualityGates(this.rules, this.config.projectDir);
      const testsGate = qualityGates.find((gate) => gate.name === "tests_pass" || gate.name === "unit_tests");
      if (testsGate) testResult.passed = testResult.passed && testsGate.passed;
      const validatorPrompt = await this.promptBuilder.buildValidatorPrompt(module, round, testResult);
      this.spinnerStart(`[Gemini CLI] Validating ${module.id} (Round ${round})`);
      const validatorResult = await this.config.validatorAgent.execute(validatorPrompt, this.config.projectDir);
      this.spinnerStop();
      if (!validatorResult.success) {
        this.log("error", `Validator failed for ${module.id} (Round ${round}): ${validatorResult.output.slice(0, 200)}`);
        await this.stateManager.updateModule(module.id, { status: "failed", rounds: round, failure_reason: "Validation agent failed" });
        return { moduleId: module.id, approved: false, escalated: false, rounds: round, finalScore: 0 };
      }
      const reportContent = await this.feedbackManager.readFeedback(module.id, round);
      const review = reportContent ? this.feedbackManager.parseFeedback(module.id, round, reportContent) : null;
      const score = review?.score ?? 0;
      const reviewApproved = review?.valid === true && review.status === "APPROVED";
      scores.push(score);
      const mandatoryChecksPass = this.mandatoryChecksPass(testResult, qualityGates, review);
      await this.stateManager.updateModule(module.id, {
        status: reviewApproved && mandatoryChecksPass && score >= this.rules.approval_threshold ? "approved" : "in_progress",
        rounds: round,
        scores: [...scores],
        last_execution: { coder: coderResult.success ? "success" : "failed", validator: validatorResult.success ? "success" : "failed", tests: mandatoryChecksPass, at: (/* @__PURE__ */ new Date()).toISOString() }
      });
      if (score >= this.rules.approval_threshold && reviewApproved && mandatoryChecksPass) {
        approved = true;
        this.log("success", `${module.id} approved in round ${round} (score: ${score}/10)`);
      } else {
        this.log("warn", `${module.id} needs revision (score: ${score}/10, round ${round}/${this.rules.max_iterations}; quality gates: ${mandatoryChecksPass ? "passed" : "failed"})`);
        round++;
      }
    }
    if (!approved) {
      this.log("error", `${module.id} not approved after ${this.rules.max_iterations} rounds`);
      await this.stateManager.updateModule(module.id, { status: "escalated" });
      return {
        moduleId: module.id,
        approved: false,
        escalated: true,
        rounds: round - 1,
        finalScore: scores[scores.length - 1] ?? 0
      };
    }
    return {
      moduleId: module.id,
      approved: true,
      escalated: false,
      rounds: round,
      finalScore: scores[scores.length - 1] ?? 0
    };
  }
  mandatoryChecksPass(testResult, gates, review) {
    for (const check of this.rules.required_checks) {
      if (check === "tests_pass" && !testResult.passed) return false;
      if (check === "no_critical_issues" && review?.status !== "APPROVED") return false;
      const gate = gates.find((item) => item.name === check);
      if (gate && !gate.passed) return false;
      if (!gate && !["tests_pass", "no_critical_issues"].includes(check)) return false;
    }
    return true;
  }
  async runTests(modulePath) {
    try {
      if (!this.rules.test_command && !existsSync5(join5(this.config.projectDir, "package.json"))) {
        return { passed: true, output: "No configured test command or package manifest; test gate not applicable.", testsRun: 0, testsPassed: 0 };
      }
      const configured = this.rules.test_command ?? "npm test -- --run";
      const [command, ...args] = configured.split(/\s+/);
      const result = await execa2(command, args, {
        cwd: this.config.projectDir,
        reject: false,
        timeout: 5 * 60 * 1e3
        // 5 minute timeout for tests
      });
      const output = result.stdout + "\n" + result.stderr;
      const passMatch = output.match(/(\d+)\s+passed/i);
      const failMatch = output.match(/(\d+)\s+failed/i);
      const passed = parseInt(passMatch?.[1] ?? "0", 10);
      const failed = parseInt(failMatch?.[1] ?? "0", 10);
      const coverageMatch = output.match(/Coverage:\s*([\d.]+%)/i);
      return {
        passed: result.exitCode === 0,
        output,
        testsRun: passed + failed,
        testsPassed: passed,
        coverage: coverageMatch?.[1]
      };
    } catch {
      return {
        passed: false,
        output: "Failed to run tests",
        testsRun: 0,
        testsPassed: 0
      };
    }
  }
};

// src/agents/huggingface-agent.ts
import { InferenceClient } from "@huggingface/inference";
import { readFile as readFile6, readdir as readdir2 } from "fs/promises";

// src/execution/safe-workspace.ts
import { mkdir as mkdir4, readFile as readFile5, writeFile as writeFile4 } from "fs/promises";
import { dirname as dirname3, isAbsolute, relative, resolve } from "path";
var WorkspaceSecurityError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "WorkspaceSecurityError";
  }
};
function safeWorkspacePath(workspace, requested) {
  if (isAbsolute(requested)) throw new WorkspaceSecurityError("Absolute paths are not permitted");
  const root = resolve(workspace);
  const target = resolve(root, requested);
  const rel = relative(root, target);
  if (rel.startsWith("..") || isAbsolute(rel)) throw new WorkspaceSecurityError("Path escapes assigned workspace");
  if (rel === ".dualforge" || rel.startsWith(".dualforge\\") || rel.startsWith(".dualforge/")) throw new WorkspaceSecurityError("DualForge control files are protected");
  return target;
}

// src/agents/huggingface-agent.ts
var DEFAULT_SYSTEM = `You are DualForge's coding agent. Return ONLY valid JSON matching {"summary":string,"actions":CodingAction[]}. Never return shell commands. Use read_file/list_files actions to inspect context, then create_file/modify_file/delete_file actions. Paths are relative to the assigned workspace. Do not modify .dualforge control files.`;
var HuggingFaceAgent = class {
  name = "huggingface-coder";
  client;
  model;
  options;
  constructor(options = {}) {
    const token = process.env.HF_TOKEN;
    if (!token) throw new Error("HF_TOKEN is required for HuggingFaceAgent");
    this.client = new InferenceClient(token);
    this.model = options.model || process.env.HF_MODEL || "";
    if (!this.model) throw new Error("HF_MODEL is required for HuggingFaceAgent");
    this.options = {
      model: this.model,
      timeoutMs: options.timeoutMs ?? 12e4,
      retries: options.retries ?? 3,
      maxSteps: options.maxSteps ?? 5,
      systemInstructions: options.systemInstructions ?? DEFAULT_SYSTEM
    };
  }
  async isAvailable() {
    return Boolean(process.env.HF_TOKEN && this.model);
  }
  async execute(prompt, workingDir) {
    const started = Date.now();
    let current = prompt;
    let summary = "";
    const changed = [];
    try {
      for (let step = 0; step < this.options.maxSteps; step++) {
        const response = await this.request(current);
        const parsed = parseCodingResponse(response);
        const observations = [];
        for (const action of parsed.actions) {
          if (action.type === "read_file") {
            observations.push(`FILE ${action.path}:
${await readFile6(safeWorkspacePath(workingDir, action.path), "utf8")}`);
          } else if (action.type === "list_files") {
            const dir = safeWorkspacePath(workingDir, action.path ?? ".");
            observations.push(`FILES ${action.path ?? "."}: ${await readdir2(dir)}`);
          } else if (action.type === "create_file" || action.type === "modify_file") {
            const target = safeWorkspacePath(workingDir, action.path);
            const { mkdir: mkdir7, writeFile: writeFile7 } = await import("fs/promises");
            const { dirname: dirname6 } = await import("path");
            await mkdir7(dirname6(target), { recursive: true });
            await writeFile7(target, action.content, "utf8");
            changed.push(action.path);
          } else if (action.type === "delete_file") {
            throw new Error(`Deletion requires explicit host approval: ${action.path}`);
          } else if (action.type === "submit_for_testing") {
            observations.push("Testing is controlled by the orchestrator and will run after the coding step.");
          }
        }
        summary = parsed.summary;
        if (observations.length === 0) break;
        current = `${prompt}

Controlled workspace observations from step ${step + 1}:
${observations.join("\n\n")}
Apply only the remaining required changes and return JSON.`;
      }
      return { success: true, output: summary, exitCode: 0, duration: Date.now() - started, filesChanged: [...new Set(changed)] };
    } catch (error) {
      return { success: false, output: error instanceof Error ? error.message : "Hugging Face agent failed", exitCode: 1, duration: Date.now() - started, errorCode: "HF_AGENT_FAILED", filesChanged: changed };
    }
  }
  async request(prompt) {
    let lastError = "Hugging Face request failed";
    for (let attempt = 0; attempt <= this.options.retries; attempt++) {
      try {
        const result = await this.client.chatCompletion({ model: this.model, messages: [{ role: "system", content: this.options.systemInstructions }, { role: "user", content: prompt }], max_tokens: 4e3, temperature: 0.1 });
        const content = result.choices[0]?.message?.content;
        if (typeof content !== "string") throw new Error("Hugging Face returned no text response");
        return content;
      } catch (error) {
        lastError = error instanceof Error ? error.message : lastError;
        if (attempt < this.options.retries) await new Promise((resolve2) => setTimeout(resolve2, Math.min(1e3 * 2 ** attempt, 8e3)));
      }
    }
    throw new Error(`Hugging Face request failed: ${lastError}`);
  }
};
function parseCodingResponse(raw) {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1] ?? raw;
  const value = JSON.parse(fenced);
  if (typeof value.summary !== "string" || !Array.isArray(value.actions)) throw new Error("Invalid coding action response");
  for (const action of value.actions) {
    if (!action || typeof action !== "object" || typeof action.type !== "string") throw new Error("Invalid coding action");
    if (["read_file", "create_file", "modify_file", "delete_file"].includes(action.type) && (!("path" in action) || typeof action.path !== "string")) throw new Error("Coding action path is required");
    if (["create_file", "modify_file"].includes(action.type) && (!("content" in action) || typeof action.content !== "string")) throw new Error("Coding action content is required");
    if (!["read_file", "list_files", "create_file", "modify_file", "delete_file", "submit_for_testing"].includes(action.type)) throw new Error(`Unsupported coding action: ${action.type}`);
  }
  return value;
}

// src/agents/gemini-agent.ts
import { execa as execa3 } from "execa";
var AGENT_TIMEOUT = 30 * 60 * 1e3;
var GeminiAgent = class {
  name = "gemini-cli";
  async isAvailable() {
    try {
      await execa3("gemini", ["--version"]);
      return true;
    } catch {
      return false;
    }
  }
  async execute(prompt, workingDir) {
    const startTime = Date.now();
    try {
      const result = await execa3("gemini", ["-p", prompt, "--yolo"], {
        cwd: workingDir,
        timeout: AGENT_TIMEOUT,
        reject: false
      });
      return {
        success: result.exitCode === 0,
        output: result.stdout + (result.stderr ? `
${result.stderr}` : ""),
        exitCode: result.exitCode ?? 1,
        duration: Date.now() - startTime,
        validationReport: parseValidationReport(result.stdout)
      };
    } catch (error) {
      const err = error;
      return {
        success: false,
        output: err.timedOut ? "Agent timed out after 30 minutes" : `Agent crashed: ${err.message}`,
        exitCode: 1,
        duration: Date.now() - startTime
      };
    }
  }
};
function parseValidationReport(raw) {
  const candidate = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1] ?? raw.trim();
  try {
    const value = JSON.parse(candidate);
    if (typeof value.score !== "number" || value.score < 0 || value.score > 10 || typeof value.approved !== "boolean" || typeof value.reason !== "string") return void 0;
    const list = (input) => Array.isArray(input) && input.every((item) => typeof item === "string");
    if (!list(value.issues) || !list(value.missingRequirements) || !list(value.securityIssues) || !list(value.suggestions)) return void 0;
    return value;
  } catch {
    return void 0;
  }
}

// src/utils/cli-detector.ts
import { execa as execa4 } from "execa";
async function detectClis() {
  const gemini = await checkCli("gemini");
  const coder = process.env.CODER_PROVIDER === "groq" ? "groq" : process.env.CODER_PROVIDER === "openrouter" ? "openrouter" : "huggingface";
  return { gemini, coder, huggingface: Boolean(process.env.HF_TOKEN && process.env.HF_MODEL), groq: Boolean(process.env.GROQ_API_KEY && process.env.GROQ_MODEL), openrouter: Boolean(process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_MODEL) };
}
async function checkCli(command) {
  try {
    await execa4(command, ["--version"]);
    return true;
  } catch {
    return false;
  }
}
function formatMissingClis(status2) {
  const errors = [];
  if (status2.huggingface === void 0 && status2.claude !== void 0) {
    if (!status2.claude) errors.push("Legacy coder CLI unavailable; configure OPENAI_API_KEY for v1.1.");
    if (!status2.gemini) errors.push("Gemini CLI not found. Install: npm install -g @google/gemini-cli");
    return errors;
  }
  if (status2.coder === "groq") {
    if (!status2.groq) errors.push("GROQ_API_KEY and GROQ_MODEL are required. Configure them in the environment.");
  } else if (status2.coder === "openrouter") {
    if (!status2.openrouter) errors.push("OPENROUTER_API_KEY and OPENROUTER_MODEL are required. Configure them in the environment.");
  } else if (!status2.huggingface) {
    errors.push("HF_TOKEN and HF_MODEL are required. Configure them in the environment.");
  }
  if (!status2.gemini) {
    errors.push(
      "Gemini CLI not found. Install: npm install -g @google/gemini-cli"
    );
  }
  return errors;
}

// src/config.ts
import { readFile as readFile7 } from "fs/promises";
import { existsSync as existsSync6 } from "fs";
import { join as join6 } from "path";
import { parse as parseYaml2 } from "yaml";
async function loadConfig(baseDir) {
  const path = join6(baseDir, ".dualforge", "config.yaml");
  if (!existsSync6(path)) return { validation_rules: {}, coder: { provider: process.env.CODER_PROVIDER, model: void 0, baseUrl: process.env.OPENROUTER_BASE_URL }, validator: {} };
  const raw = parseYaml2(await readFile7(path, "utf8"));
  const coder = raw.coder ?? {};
  const pipeline = raw.pipeline ?? {};
  const validator = raw.validator ?? {};
  const value = (key, fallback) => pipeline[key] ?? fallback;
  return { coder: { provider: process.env.CODER_PROVIDER ?? (typeof coder.agent === "string" ? coder.agent : void 0), model: typeof coder.model === "string" ? coder.model : void 0, baseUrl: process.env.OPENROUTER_BASE_URL, maxTokens: Number(process.env.OPENROUTER_MAX_TOKENS ?? 8192), timeoutMs: Number(coder.timeout ?? 12e4), retries: Number(coder.retries ?? 3) }, validator: { model: typeof validator.model === "string" ? validator.model : void 0, timeoutMs: Number(validator.timeout ?? 18e5) }, validation_rules: {
    max_iterations: Number(value("max_iterations", 5)),
    approval_threshold: Number(value("approval_threshold", 8)),
    required_checks: Array.isArray(value("required_checks", [])) ? value("required_checks", []) : [],
    test_command: typeof value("test_command", void 0) === "string" ? value("test_command", void 0) : void 0,
    typecheck_command: typeof value("typecheck_command", void 0) === "string" ? value("typecheck_command", void 0) : void 0,
    lint_command: typeof value("lint_command", void 0) === "string" ? value("lint_command", void 0) : void 0,
    security_command: typeof value("security_command", void 0) === "string" ? value("security_command", void 0) : void 0,
    execution_timeout: Number(value("execution_timeout", coder.timeout ?? 3e5)),
    allowed_commands: Array.isArray(value("allowed_commands", [])) ? value("allowed_commands", []) : void 0
  } };
}

// src/agents/groq-agent.ts
import { mkdir as mkdir5, readFile as readFile8, readdir as readdir3, writeFile as writeFile5 } from "fs/promises";
import { dirname as dirname4 } from "path";
var SYSTEM = 'You are DualForge coding agent. Return only JSON matching {"summary":string,"actions":CodingAction[]}. Never return shell commands. Use controlled file actions only and never modify .dualforge.';
var GroqAgent = class {
  name = "groq-coder";
  apiKey;
  model;
  options;
  constructor(options = {}) {
    this.apiKey = process.env.GROQ_API_KEY ?? "";
    this.model = options.model || process.env.GROQ_MODEL || "";
    if (!this.apiKey) throw new Error("GROQ_API_KEY is required for GroqAgent");
    if (!this.model) throw new Error("GROQ_MODEL is required for GroqAgent");
    this.options = { model: this.model, timeoutMs: options.timeoutMs ?? 12e4, retries: options.retries ?? 3, maxSteps: options.maxSteps ?? 5, systemInstructions: options.systemInstructions ?? SYSTEM };
  }
  async isAvailable() {
    return Boolean(this.apiKey && this.model);
  }
  async execute(prompt, workingDir) {
    const started = Date.now();
    const changed = [];
    let current = prompt;
    let summary = "";
    try {
      for (let step = 0; step < this.options.maxSteps; step++) {
        const parsed = parseCodingResponse(await this.request(current));
        const observations = [];
        for (const action of parsed.actions) {
          if (action.type === "read_file") observations.push(`FILE ${action.path}:
${await readFile8(safeWorkspacePath(workingDir, action.path), "utf8")}`);
          else if (action.type === "list_files") observations.push(`FILES ${action.path ?? "."}: ${await readdir3(safeWorkspacePath(workingDir, action.path ?? "."))}`);
          else if (action.type === "create_file" || action.type === "modify_file") {
            const target = safeWorkspacePath(workingDir, action.path);
            await mkdir5(dirname4(target), { recursive: true });
            await writeFile5(target, action.content, "utf8");
            changed.push(action.path);
          } else if (action.type === "delete_file") throw new Error(`Deletion requires explicit host approval: ${action.path}`);
          else if (action.type === "submit_for_testing") observations.push("Testing is controlled by the orchestrator.");
        }
        summary = parsed.summary;
        if (!observations.length) break;
        current = `${prompt}

Controlled workspace observations from step ${step + 1}:
${observations.join("\n\n")}
Apply remaining changes and return JSON.`;
      }
      return { success: true, output: summary, exitCode: 0, duration: Date.now() - started, filesChanged: [...new Set(changed)] };
    } catch (error) {
      return { success: false, output: error instanceof Error ? error.message : "Groq agent failed", exitCode: 1, duration: Date.now() - started, errorCode: "GROQ_AGENT_FAILED", filesChanged: changed };
    }
  }
  async request(prompt) {
    let lastError = "Groq request failed";
    for (let attempt = 0; attempt <= this.options.retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: this.model, messages: [{ role: "system", content: this.options.systemInstructions }, { role: "user", content: prompt }], temperature: 0.1, max_tokens: 4e3, response_format: { type: "json_object" } }), signal: controller.signal });
        if (!response.ok) throw new Error(`Groq request failed (HTTP ${response.status})`);
        const body = await response.json();
        const content = body.choices?.[0]?.message?.content;
        if (typeof content !== "string") throw new Error("Groq returned no text response");
        return content;
      } catch (error) {
        lastError = error instanceof Error ? error.message : lastError;
        if (attempt < this.options.retries) await new Promise((resolve2) => setTimeout(resolve2, Math.min(1e3 * 2 ** attempt, 8e3)));
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error(lastError);
  }
};

// src/agents/openrouter-agent.ts
import { mkdir as mkdir6, readFile as readFile9, readdir as readdir4, writeFile as writeFile6 } from "fs/promises";
import { dirname as dirname5 } from "path";
var SYSTEM2 = 'You are DualForge coding agent. Return only JSON matching {"summary":string,"actions":CodingAction[]}. Never return shell commands. Use controlled file actions only and never modify .dualforge.';
var OpenRouterAgent = class {
  name = "openrouter-coder";
  apiKey;
  model;
  baseUrl;
  options;
  constructor(options = {}) {
    this.apiKey = process.env.OPENROUTER_API_KEY ?? "";
    this.model = options.model || process.env.OPENROUTER_MODEL || "";
    this.baseUrl = (options.baseUrl || process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/$/, "");
    if (!this.apiKey) throw new Error("OPENROUTER_API_KEY is required for OpenRouterAgent");
    if (!this.model) throw new Error("OPENROUTER_MODEL is required for OpenRouterAgent");
    this.options = { model: this.model, baseUrl: this.baseUrl, timeoutMs: options.timeoutMs ?? 12e4, retries: options.retries ?? 3, maxSteps: options.maxSteps ?? 5, maxTokens: options.maxTokens ?? Number(process.env.OPENROUTER_MAX_TOKENS ?? 8192), systemInstructions: options.systemInstructions ?? SYSTEM2 };
  }
  async isAvailable() {
    return Boolean(this.apiKey && this.model);
  }
  async execute(prompt, workingDir) {
    const started = Date.now();
    const changed = [];
    let current = prompt;
    let summary = "";
    try {
      for (let step = 0; step < this.options.maxSteps; step++) {
        const parsed = parseCodingResponse(await this.request(current));
        const observations = [];
        for (const action of parsed.actions) {
          if (action.type === "read_file") observations.push(`FILE ${action.path}:
${await readFile9(safeWorkspacePath(workingDir, action.path), "utf8")}`);
          else if (action.type === "list_files") observations.push(`FILES ${action.path ?? "."}: ${await readdir4(safeWorkspacePath(workingDir, action.path ?? "."))}`);
          else if (action.type === "create_file" || action.type === "modify_file") {
            const target = safeWorkspacePath(workingDir, action.path);
            await mkdir6(dirname5(target), { recursive: true });
            await writeFile6(target, action.content, "utf8");
            changed.push(action.path);
          } else if (action.type === "delete_file") throw new Error(`Deletion requires explicit host approval: ${action.path}`);
          else if (action.type === "submit_for_testing") observations.push("Testing is controlled by the orchestrator.");
        }
        summary = parsed.summary;
        if (!observations.length) break;
        current = `${prompt}

Controlled workspace observations from step ${step + 1}:
${observations.join("\n\n")}
Apply remaining changes and return JSON.`;
      }
      return { success: true, output: summary, exitCode: 0, duration: Date.now() - started, filesChanged: [...new Set(changed)] };
    } catch (error) {
      return { success: false, output: error instanceof Error ? error.message : "OpenRouter agent failed", exitCode: 1, duration: Date.now() - started, errorCode: "OPENROUTER_AGENT_FAILED", filesChanged: changed };
    }
  }
  async request(prompt) {
    let lastError = "OpenRouter request failed";
    for (let attempt = 0; attempt <= this.options.retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);
      try {
        const response = await fetch(`${this.options.baseUrl}/chat/completions`, { method: "POST", headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json", "HTTP-Referer": process.env.OPENROUTER_SITE_URL ?? "https://github.com/vaishnavvv-r/dualforge", "X-Title": "DualForge" }, body: JSON.stringify({ model: this.model, stream: false, messages: [{ role: "system", content: this.options.systemInstructions }, { role: "user", content: prompt }], temperature: 0.1, max_tokens: this.options.maxTokens }), signal: controller.signal });
        this.debugResponse(response.status, this.model);
        if (!response.ok) {
          const message = await response.text().catch(() => "");
          const suffix = message.length > 200 ? message.slice(0, 200) : message;
          if (response.status === 401) throw new Error("OpenRouter authentication failed. Check OPENROUTER_API_KEY.");
          if (response.status === 402) throw new Error("OpenRouter request requires credits or the selected model is unavailable on the free tier.");
          if (response.status === 404) throw new Error(`OpenRouter model or endpoint not found. Check OPENROUTER_MODEL.${suffix ? ` ${suffix}` : ""}`);
          if (response.status === 429) throw new Error("OpenRouter rate limit reached. Wait and retry, or choose another available free model.");
          if (response.status >= 500) throw new Error(`OpenRouter provider unavailable (HTTP ${response.status}).`);
          throw new Error(`OpenRouter request failed (HTTP ${response.status}).${suffix ? ` ${suffix}` : ""}`);
        }
        const body = await response.json();
        this.debugBody(body);
        if (body.error) throw new Error(`OpenRouter API error${body.error.code ? ` (${body.error.code})` : ""}: ${body.error.message}`);
        const choice = body.choices?.[0];
        if (choice?.error) throw new Error(`OpenRouter choice error${choice.error.code ? ` (${choice.error.code})` : ""}: ${choice.error.message}`);
        const content = choice?.message?.content;
        if (typeof content === "string" && content.trim()) return content;
        if (Array.isArray(content)) {
          const text = content.filter((part) => Boolean(part && typeof part === "object")).map((part) => part.text ?? "").join("");
          if (text.trim()) return text;
        }
        const finishReason = choice?.finish_reason;
        const nativeFinishReason = choice?.native_finish_reason;
        const reasoningTokens = body.usage?.completion_tokens_details?.reasoning_tokens;
        const reasoningNote = reasoningTokens ? `; reasoning tokens: ${reasoningTokens}` : "";
        throw new Error(`OpenRouter returned an empty response${finishReason ? ` (finish reason: ${finishReason}` : ""}${nativeFinishReason ? `${finishReason ? ", " : " ("}native finish reason: ${nativeFinishReason}` : ""}${finishReason ? ")" : nativeFinishReason ? ")" : ""}${reasoningNote}. Reasoning is not treated as source code; increase OPENROUTER_MAX_TOKENS or choose a coding model.`);
      } catch (error) {
        lastError = error instanceof Error ? error.message : lastError;
        const retryable = /429|5\d\d|timeout|network|fetch|empty response|reasoning tokens/i.test(lastError);
        if (attempt < this.options.retries && retryable) await new Promise((resolve2) => setTimeout(resolve2, Math.min(1e3 * 2 ** attempt, 8e3)));
        else if (!retryable) break;
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error(lastError);
  }
  debugResponse(status2, model) {
    if (process.env.OPENROUTER_DEBUG === "true") console.error(`[OpenRouter debug] status=${status2} model=${model}`);
  }
  debugBody(body) {
    if (process.env.OPENROUTER_DEBUG !== "true") return;
    const choice = body.choices?.[0];
    console.error("[OpenRouter debug]", JSON.stringify({
      topLevelError: body.error ? { code: body.error.code, message: body.error.message } : void 0,
      choiceCount: body.choices?.length ?? 0,
      choiceError: choice?.error ? { code: choice.error.code, message: choice.error.message } : void 0,
      finishReason: choice?.finish_reason,
      nativeFinishReason: choice?.native_finish_reason,
      hasContent: typeof choice?.message?.content === "string" ? Boolean(choice.message.content.trim()) : Array.isArray(choice?.message?.content),
      hasReasoning: Boolean(choice?.message?.reasoning),
      usage: body.usage
    }));
  }
};

// src/commands/run.ts
async function run() {
  const cwd = process.cwd();
  const specPath = join7(cwd, ".dualforge", "spec.yaml");
  if (!existsSync7(specPath)) {
    logger.error('No spec found. Run "dualforge init" first.');
    process.exit(1);
  }
  logger.startSpinner("Checking CLI tools...");
  const cliStatus = await detectClis();
  logger.stopSpinner();
  const missingClis = formatMissingClis(cliStatus);
  if (missingClis.length > 0) {
    for (const msg of missingClis) {
      logger.error(msg);
    }
    process.exit(1);
  }
  logger.startSpinner("Parsing spec.yaml...");
  let spec;
  try {
    spec = await parseSpecFile(specPath);
    logger.stopSpinner("Spec parsed successfully");
  } catch (error) {
    logger.failSpinner("Failed to parse spec.yaml");
    logger.error(error.message);
    process.exit(1);
  }
  if (!spec) return;
  logger.info(`Starting DualForge pipeline for "${spec.project.name}"`);
  logger.info(`Modules: ${spec.modules.map((m) => m.id).join(", ")}`);
  logger.info(`Max iterations per module: ${spec.validation_rules.max_iterations}`);
  logger.info(`Approval threshold: ${spec.validation_rules.approval_threshold}/10`);
  logger.info("");
  const configured = await loadConfig(cwd);
  const coderAgent = configured.coder.provider === "groq" ? new GroqAgent({ model: configured.coder.model, timeoutMs: configured.coder.timeoutMs, retries: configured.coder.retries }) : configured.coder.provider === "openrouter" ? new OpenRouterAgent({ model: configured.coder.model, baseUrl: configured.coder.baseUrl, maxTokens: configured.coder.maxTokens, timeoutMs: configured.coder.timeoutMs, retries: configured.coder.retries }) : new HuggingFaceAgent({ model: configured.coder.model, timeoutMs: configured.coder.timeoutMs, retries: configured.coder.retries });
  const orchestrator = new Orchestrator({
    projectDir: cwd,
    spec: { ...spec, validation_rules: { ...spec.validation_rules, ...configured.validation_rules, required_checks: configured.validation_rules.required_checks?.length ? configured.validation_rules.required_checks : spec.validation_rules.required_checks } },
    coderAgent,
    validatorAgent: new GeminiAgent(),
    onLog: (level, message) => logger[level](message),
    onSpinnerStart: (msg) => logger.startSpinner(msg),
    onSpinnerStop: () => logger.stopSpinner()
  });
  const results = await orchestrator.run();
  logger.info("");
  logger.info("\u2550\u2550\u2550 Pipeline Summary \u2550\u2550\u2550");
  const headers = ["Module", "Status", "Rounds", "Score"];
  const rows = results.map((r) => [
    r.moduleId,
    r.approved ? "APPROVED" : r.escalated ? "ESCALATED" : "FAILED",
    String(r.rounds),
    r.finalScore ? `${r.finalScore}/10` : "-"
  ]);
  logger.table(headers, rows);
  const allApproved = results.every((r) => r.approved);
  logger.info("");
  if (allApproved) {
    logger.success("All modules approved! Pipeline complete.");
  } else {
    const escalated = results.filter((r) => r.escalated).length;
    logger.warn(`${escalated} module(s) need human review. Run "dualforge report <module>" to see feedback.`);
  }
}

// src/commands/status.ts
async function status() {
  const cwd = process.cwd();
  const stateManager = new StateManager(cwd);
  if (!await stateManager.exists()) {
    logger.error('No pipeline state found. Run "dualforge run" first.');
    process.exit(1);
  }
  const state = await stateManager.load();
  logger.info(`Project: ${state.project}`);
  logger.info(`Started: ${state.started_at}`);
  if (state.current_module) {
    logger.info(`Current: ${state.current_module} (round ${state.current_round})`);
  }
  logger.info("");
  const headers = ["Module", "Status", "Rounds", "Scores", "Approved At"];
  const rows = Object.entries(state.modules).map(([id, mod]) => [
    id,
    mod.status.toUpperCase(),
    String(mod.rounds),
    mod.scores.length > 0 ? mod.scores.map((s) => `${s}/10`).join(", ") : "-",
    mod.approved_at ? new Date(mod.approved_at).toLocaleString() : "-"
  ]);
  logger.table(headers, rows);
}

// src/commands/resume.ts
import { join as join8 } from "path";
import { existsSync as existsSync8 } from "fs";
async function resume() {
  const cwd = process.cwd();
  const specPath = join8(cwd, ".dualforge", "spec.yaml");
  const stateManager = new StateManager(cwd);
  if (!await stateManager.exists()) {
    logger.error('No pipeline state found. Run "dualforge run" first.');
    process.exit(1);
  }
  if (!existsSync8(specPath)) {
    logger.error('No spec found. Run "dualforge init" first.');
    process.exit(1);
  }
  const cliStatus = await detectClis();
  const missingClis = formatMissingClis(cliStatus);
  if (missingClis.length > 0) {
    for (const msg of missingClis) {
      logger.error(msg);
    }
    process.exit(1);
  }
  const spec = await parseSpecFile(specPath);
  const state = await stateManager.load();
  const pendingModules = Object.entries(state.modules).filter(([_, mod]) => mod.status !== "approved").map(([id]) => id);
  if (pendingModules.length === 0) {
    logger.success("All modules are already approved! Nothing to resume.");
    return;
  }
  logger.info(`Resuming pipeline for "${spec.project.name}"`);
  logger.info(`Modules to process: ${pendingModules.join(", ")}`);
  logger.info("");
  const configured = await loadConfig(cwd);
  const coderAgent = configured.coder.provider === "groq" ? new GroqAgent({ model: configured.coder.model, timeoutMs: configured.coder.timeoutMs, retries: configured.coder.retries }) : configured.coder.provider === "openrouter" ? new OpenRouterAgent({ model: configured.coder.model, baseUrl: configured.coder.baseUrl, maxTokens: configured.coder.maxTokens, timeoutMs: configured.coder.timeoutMs, retries: configured.coder.retries }) : new HuggingFaceAgent({ model: configured.coder.model, timeoutMs: configured.coder.timeoutMs, retries: configured.coder.retries });
  const orchestrator = new Orchestrator({
    projectDir: cwd,
    spec: { ...spec, validation_rules: { ...spec.validation_rules, ...configured.validation_rules, required_checks: configured.validation_rules.required_checks?.length ? configured.validation_rules.required_checks : spec.validation_rules.required_checks } },
    coderAgent,
    validatorAgent: new GeminiAgent(),
    onLog: (level, message) => logger[level](message),
    onSpinnerStart: (msg) => logger.startSpinner(msg),
    onSpinnerStop: () => logger.stopSpinner()
  });
  const results = await orchestrator.run(true);
  logger.info("");
  logger.info("\u2550\u2550\u2550 Resume Summary \u2550\u2550\u2550");
  const headers = ["Module", "Status", "Rounds", "Score"];
  const rows = results.map((r) => [
    r.moduleId,
    r.approved ? "APPROVED" : r.escalated ? "ESCALATED" : "FAILED",
    String(r.rounds),
    r.finalScore ? `${r.finalScore}/10` : "-"
  ]);
  logger.table(headers, rows);
}

// src/commands/report.ts
async function report(moduleId) {
  const cwd = process.cwd();
  const feedbackManager = new FeedbackManager(cwd);
  const reports = await feedbackManager.getAllFeedback(moduleId);
  if (reports.length === 0) {
    logger.warn(`No feedback found for module "${moduleId}".`);
    logger.info("Make sure you have run the pipeline first: dualforge run");
    return;
  }
  logger.info(`\u2550\u2550\u2550 Feedback for module: ${moduleId} \u2550\u2550\u2550`);
  logger.info("");
  for (const feedback of reports) {
    logger.info(`--- Round ${feedback.round} (Score: ${feedback.score}/10, Status: ${feedback.status}) ---`);
    console.log(feedback.content);
    console.log("");
  }
}

// src/commands/approve.ts
async function approve(moduleId) {
  const cwd = process.cwd();
  const stateManager = new StateManager(cwd);
  if (!await stateManager.exists()) {
    logger.error('No pipeline state found. Run "dualforge run" first.');
    process.exit(1);
  }
  try {
    const modState = await stateManager.getModuleState(moduleId);
    if (modState.status === "approved") {
      logger.info(`Module "${moduleId}" is already approved.`);
      return;
    }
    await stateManager.updateModule(moduleId, { status: "approved" });
    logger.success(`Module "${moduleId}" manually approved.`);
  } catch (error) {
    logger.error(error.message);
    process.exit(1);
  }
}

// bin/dualforge.ts
var program = new Command().name("dualforge").description("Dual-agent AI coding pipeline: Hugging Face codes, Gemini validates").version("1.0.0");
program.command("init").description("Initialize DualForge in current directory").action(init);
program.command("run").description("Run the full pipeline").action(run);
program.command("status").description("Show pipeline progress").action(status);
program.command("resume").description("Resume from last checkpoint").action(resume);
program.command("report <module>").description("Show validation reports for a module").action(report);
program.command("approve <module>").description("Manually approve a module").action(approve);
program.parse();
