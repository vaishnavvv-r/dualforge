// DualForge — Dual-agent AI coding pipeline
export { parseSpec, parseSpecFile, SpecParseError } from './spec/spec-parser.js'
export type { DualForgeSpec, ModuleConfig, ValidationRules, ModuleStatus } from './spec/spec-types.js'

export { StateManager } from './state/state-manager.js'
export type { PipelineState, ModuleState } from './state/state-manager.js'
export { FeedbackManager } from './state/feedback-manager.js'
export type { FeedbackReport } from './state/feedback-manager.js'

export type { Agent, AgentResult, ValidationReport } from './agents/base-agent.js'
export { HuggingFaceAgent } from './agents/huggingface-agent.js'
export { GroqAgent } from './agents/groq-agent.js'
export { OpenRouterAgent } from './agents/openrouter-agent.js'
export type { CodingAction, CodingResponse, HuggingFaceAgentOptions } from './agents/huggingface-agent.js'
export { GeminiAgent } from './agents/gemini-agent.js'
export { PromptBuilder } from './agents/prompt-builder.js'
export type { TestResult } from './agents/prompt-builder.js'

export { Orchestrator } from './orchestrator/orchestrator.js'
export type { OrchestratorConfig, ModuleResult } from './orchestrator/orchestrator.js'
export { topologicalSort } from './orchestrator/module-queue.js'
export { SafeWorkspace, safeWorkspacePath, WorkspaceSecurityError } from './execution/safe-workspace.js'
export { loadConfig } from './config.js'
