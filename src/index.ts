// DualForge — Dual-agent AI coding pipeline
export { parseSpec, parseSpecFile, SpecParseError } from './spec/spec-parser.js'
export type { DualForgeSpec, ModuleConfig, ValidationRules, ModuleStatus } from './spec/spec-types.js'

export { StateManager } from './state/state-manager.js'
export type { PipelineState, ModuleState } from './state/state-manager.js'
export { FeedbackManager } from './state/feedback-manager.js'
export type { FeedbackReport } from './state/feedback-manager.js'

export type { Agent, AgentResult } from './agents/base-agent.js'
export { ClaudeAgent } from './agents/claude-agent.js'
export { GeminiAgent } from './agents/gemini-agent.js'
export { PromptBuilder } from './agents/prompt-builder.js'
export type { TestResult } from './agents/prompt-builder.js'

export { Orchestrator } from './orchestrator/orchestrator.js'
export type { OrchestratorConfig, ModuleResult } from './orchestrator/orchestrator.js'
export { topologicalSort } from './orchestrator/module-queue.js'
