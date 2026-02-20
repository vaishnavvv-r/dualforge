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

// src/state/state-manager.ts
import { readFile as readFile2, writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { join, dirname } from "path";
var StateManager = class {
  statePath;
  constructor(baseDir) {
    this.statePath = join(baseDir, ".dualforge", "state.json");
  }
  async initialize(spec) {
    const modules = {};
    for (const mod of spec.modules) {
      modules[mod.id] = {
        status: "pending",
        rounds: 0,
        scores: [],
        approved_at: null
      };
    }
    const state = {
      project: spec.project.name,
      started_at: (/* @__PURE__ */ new Date()).toISOString(),
      current_module: null,
      current_round: 0,
      modules
    };
    await this.save(state);
    return state;
  }
  async load() {
    const content = await readFile2(this.statePath, "utf-8");
    return JSON.parse(content);
  }
  async save(state) {
    const dir = dirname(this.statePath);
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true });
    }
    await writeFile(this.statePath, JSON.stringify(state, null, 2), "utf-8");
  }
  async exists() {
    return existsSync(this.statePath);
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
};

// src/state/feedback-manager.ts
import { readFile as readFile3, writeFile as writeFile2, mkdir as mkdir2, readdir } from "fs/promises";
import { existsSync as existsSync2 } from "fs";
import { join as join2 } from "path";
var FeedbackManager = class {
  feedbackDir;
  constructor(baseDir) {
    this.feedbackDir = join2(baseDir, ".dualforge", "feedback");
  }
  async ensureDir() {
    if (!existsSync2(this.feedbackDir)) {
      await mkdir2(this.feedbackDir, { recursive: true });
    }
  }
  getFeedbackPath(moduleId, round) {
    return join2(this.feedbackDir, `${moduleId}-r${round}.md`);
  }
  async writeFeedback(moduleId, round, content) {
    await this.ensureDir();
    const filePath = this.getFeedbackPath(moduleId, round);
    await writeFile2(filePath, content, "utf-8");
    return filePath;
  }
  async readFeedback(moduleId, round) {
    const filePath = this.getFeedbackPath(moduleId, round);
    if (!existsSync2(filePath)) {
      return null;
    }
    return readFile3(filePath, "utf-8");
  }
  async getLatestFeedback(moduleId) {
    await this.ensureDir();
    const files = await readdir(this.feedbackDir);
    const moduleFiles = files.filter((f) => f.startsWith(`${moduleId}-r`) && f.endsWith(".md")).sort();
    if (moduleFiles.length === 0) return null;
    const latestFile = moduleFiles[moduleFiles.length - 1];
    const round = this.extractRound(latestFile);
    const content = await readFile3(join2(this.feedbackDir, latestFile), "utf-8");
    return this.parseFeedback(moduleId, round, content);
  }
  async getAllFeedback(moduleId) {
    await this.ensureDir();
    const files = await readdir(this.feedbackDir);
    const moduleFiles = files.filter((f) => f.startsWith(`${moduleId}-r`) && f.endsWith(".md")).sort();
    const reports = [];
    for (const file of moduleFiles) {
      const round = this.extractRound(file);
      const content = await readFile3(join2(this.feedbackDir, file), "utf-8");
      reports.push(this.parseFeedback(moduleId, round, content));
    }
    return reports;
  }
  parseFeedback(moduleId, round, content) {
    const score = this.extractScore(content);
    const status = this.extractStatus(content);
    return {
      moduleId,
      round,
      score,
      status,
      content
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

// src/agents/claude-agent.ts
import { execa } from "execa";
var AGENT_TIMEOUT = 30 * 60 * 1e3;
var ClaudeAgent = class {
  name = "claude-code";
  async isAvailable() {
    try {
      await execa("claude", ["--version"]);
      return true;
    } catch {
      return false;
    }
  }
  async execute(prompt, workingDir) {
    const startTime = Date.now();
    try {
      const result = await execa("claude", ["-p", prompt, "--dangerously-skip-permissions"], {
        cwd: workingDir,
        timeout: AGENT_TIMEOUT,
        reject: false
      });
      return {
        success: result.exitCode === 0,
        output: result.stdout + (result.stderr ? `
${result.stderr}` : ""),
        exitCode: result.exitCode ?? 1,
        duration: Date.now() - startTime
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

// src/agents/gemini-agent.ts
import { execa as execa2 } from "execa";
var AGENT_TIMEOUT2 = 30 * 60 * 1e3;
var GeminiAgent = class {
  name = "gemini-cli";
  async isAvailable() {
    try {
      await execa2("gemini", ["--version"]);
      return true;
    } catch {
      return false;
    }
  }
  async execute(prompt, workingDir) {
    const startTime = Date.now();
    try {
      const result = await execa2("gemini", ["-p", prompt, "--yolo"], {
        cwd: workingDir,
        timeout: AGENT_TIMEOUT2,
        reject: false
      });
      return {
        success: result.exitCode === 0,
        output: result.stdout + (result.stderr ? `
${result.stderr}` : ""),
        exitCode: result.exitCode ?? 1,
        duration: Date.now() - startTime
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

// src/agents/prompt-builder.ts
import { readFile as readFile4 } from "fs/promises";
import { existsSync as existsSync3 } from "fs";
import { join as join3 } from "path";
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
    const templatePath = join3(this.baseDir, ".dualforge", "prompts", filename);
    if (!existsSync3(templatePath)) {
      return null;
    }
    return readFile4(templatePath, "utf-8");
  }
};

// src/orchestrator/orchestrator.ts
import { execa as execa3 } from "execa";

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
    let round = 1;
    let approved = false;
    const scores = [];
    await this.stateManager.updateModule(module.id, { status: "in_progress" });
    while (!approved && round <= this.rules.max_iterations) {
      await this.stateManager.setCurrentModule(module.id, round);
      const feedback = round > 1 ? await this.feedbackManager.getLatestFeedback(module.id) : null;
      const coderPrompt = await this.promptBuilder.buildCoderPrompt(module, round, feedback);
      this.spinnerStart(`[Claude Code] Implementing ${module.id} (Round ${round})`);
      const coderResult = await this.config.coderAgent.execute(coderPrompt, this.config.projectDir);
      this.spinnerStop();
      if (!coderResult.success) {
        this.log("error", `Coder failed for ${module.id} (Round ${round}): ${coderResult.output.slice(0, 200)}`);
      }
      const testResult = await this.runTests(module.path);
      const validatorPrompt = await this.promptBuilder.buildValidatorPrompt(module, round, testResult);
      this.spinnerStart(`[Gemini CLI] Validating ${module.id} (Round ${round})`);
      const validatorResult = await this.config.validatorAgent.execute(validatorPrompt, this.config.projectDir);
      this.spinnerStop();
      if (!validatorResult.success) {
        this.log("error", `Validator failed for ${module.id} (Round ${round}): ${validatorResult.output.slice(0, 200)}`);
      }
      const review = await this.feedbackManager.getLatestFeedback(module.id);
      const score = review?.score ?? 0;
      const reviewApproved = review?.status === "APPROVED";
      scores.push(score);
      await this.stateManager.updateModule(module.id, {
        status: reviewApproved && score >= this.rules.approval_threshold ? "approved" : "in_progress",
        rounds: round,
        scores: [...scores]
      });
      if (score >= this.rules.approval_threshold && reviewApproved) {
        approved = true;
        this.log("success", `${module.id} approved in round ${round} (score: ${score}/10)`);
      } else {
        this.log("warn", `${module.id} needs revision (score: ${score}/10, round ${round}/${this.rules.max_iterations})`);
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
  async runTests(modulePath) {
    try {
      const result = await execa3("npm", ["test", "--", `--filter=${modulePath}`], {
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
export {
  ClaudeAgent,
  FeedbackManager,
  GeminiAgent,
  Orchestrator,
  PromptBuilder,
  SpecParseError,
  StateManager,
  parseSpec,
  parseSpecFile,
  topologicalSort
};
