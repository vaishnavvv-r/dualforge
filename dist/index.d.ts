interface DualForgeSpec {
    project: ProjectConfig;
    stack: StackConfig;
    architecture: ArchitectureConfig;
    modules: ModuleConfig[];
    validation_rules: ValidationRules;
}
interface ProjectConfig {
    name: string;
    description: string;
    version: string;
}
interface StackConfig {
    language: string;
    runtime: string;
    framework?: string;
    testing?: string;
    [key: string]: string | undefined;
}
interface ArchitectureConfig {
    pattern: string;
    description?: string;
    layers?: string[];
    [key: string]: unknown;
}
interface ModuleConfig {
    id: string;
    name: string;
    path: string;
    depends_on: string[];
    description: string;
    deliverables: string[];
    test_requirements: string[];
}
interface ValidationRules {
    max_iterations: number;
    approval_threshold: number;
    required_checks: string[];
    test_command?: string;
    typecheck_command?: string;
    lint_command?: string;
    security_command?: string;
    execution_timeout?: number;
    allowed_commands?: string[];
}
type ModuleStatus = 'pending' | 'in_progress' | 'approved' | 'failed' | 'escalated';

declare class SpecParseError extends Error {
    constructor(message: string);
}
declare function parseSpecFile(filePath: string): Promise<DualForgeSpec>;
declare function parseSpec(yamlContent: string): DualForgeSpec;

interface ModuleState {
    status: ModuleStatus;
    rounds: number;
    scores: number[];
    approved_at: string | null;
    failure_reason?: string | null;
    last_execution?: {
        coder: string;
        validator: string;
        tests: boolean;
        at: string;
    };
}
interface PipelineState {
    project: string;
    started_at: string;
    current_module: string | null;
    current_round: number;
    modules: Record<string, ModuleState>;
    status?: 'running' | 'completed' | 'failed' | 'paused';
    updated_at?: string;
}
declare class StateManager {
    private statePath;
    constructor(baseDir: string);
    initialize(spec: DualForgeSpec): Promise<PipelineState>;
    load(): Promise<PipelineState>;
    save(state: PipelineState): Promise<void>;
    exists(): Promise<boolean>;
    updateModule(moduleId: string, updates: Partial<ModuleState>): Promise<PipelineState>;
    setCurrentModule(moduleId: string, round: number): Promise<PipelineState>;
    getModuleState(moduleId: string): Promise<ModuleState>;
    private validate;
}

interface FeedbackReport {
    moduleId: string;
    round: number;
    score: number;
    status: 'APPROVED' | 'NEEDS_REVISION';
    content: string;
    generatedAt?: string;
    valid?: boolean;
}
declare class FeedbackManager {
    private feedbackDir;
    constructor(baseDir: string);
    ensureDir(): Promise<void>;
    getFeedbackPath(moduleId: string, round: number): string;
    writeFeedback(moduleId: string, round: number, content: string): Promise<string>;
    readFeedback(moduleId: string, round: number): Promise<string | null>;
    getLatestFeedback(moduleId: string): Promise<FeedbackReport | null>;
    getAllFeedback(moduleId: string): Promise<FeedbackReport[]>;
    parseFeedback(moduleId: string, round: number, content: string): FeedbackReport;
    extractScore(content: string): number;
    extractStatus(content: string): 'APPROVED' | 'NEEDS_REVISION';
    private extractRound;
}

interface AgentResult {
    success: boolean;
    output: string;
    exitCode: number;
    duration: number;
    tokenUsage?: {
        input: number;
        output: number;
        total: number;
    };
    filesChanged?: string[];
    errorCode?: string;
    validationReport?: ValidationReport;
}
interface ValidationReport {
    score: number;
    approved: boolean;
    issues: string[];
    missingRequirements: string[];
    securityIssues: string[];
    suggestions: string[];
    reason: string;
}
interface Agent {
    name: string;
    execute(prompt: string, workingDir: string): Promise<AgentResult>;
    isAvailable(): Promise<boolean>;
}

type CodingAction = {
    type: 'read_file';
    path: string;
} | {
    type: 'list_files';
    path?: string;
} | {
    type: 'create_file' | 'modify_file';
    path: string;
    content: string;
} | {
    type: 'delete_file';
    path: string;
} | {
    type: 'submit_for_testing';
};
interface CodingResponse {
    summary: string;
    actions: CodingAction[];
}
interface HuggingFaceAgentOptions {
    model?: string;
    timeoutMs?: number;
    retries?: number;
    maxSteps?: number;
    systemInstructions?: string;
}
declare class HuggingFaceAgent implements Agent {
    readonly name = "huggingface-coder";
    private readonly client;
    private readonly model;
    private readonly options;
    constructor(options?: HuggingFaceAgentOptions);
    isAvailable(): Promise<boolean>;
    execute(prompt: string, workingDir: string): Promise<AgentResult>;
    private request;
}

interface GroqAgentOptions {
    model?: string;
    timeoutMs?: number;
    retries?: number;
    maxSteps?: number;
    systemInstructions?: string;
}
declare class GroqAgent implements Agent {
    readonly name = "groq-coder";
    private readonly apiKey;
    private readonly model;
    private readonly options;
    constructor(options?: GroqAgentOptions);
    isAvailable(): Promise<boolean>;
    execute(prompt: string, workingDir: string): Promise<AgentResult>;
    private request;
}

interface OpenRouterAgentOptions {
    model?: string;
    baseUrl?: string;
    timeoutMs?: number;
    retries?: number;
    maxSteps?: number;
    maxTokens?: number;
    systemInstructions?: string;
}
declare class OpenRouterAgent implements Agent {
    readonly name = "openrouter-coder";
    private readonly apiKey;
    private readonly model;
    private readonly baseUrl;
    private readonly options;
    constructor(options?: OpenRouterAgentOptions);
    isAvailable(): Promise<boolean>;
    execute(prompt: string, workingDir: string): Promise<AgentResult>;
    private request;
    private debugResponse;
    private debugBody;
}

declare class GeminiAgent implements Agent {
    name: string;
    isAvailable(): Promise<boolean>;
    execute(prompt: string, workingDir: string): Promise<AgentResult>;
}

interface TestResult {
    passed: boolean;
    output: string;
    testsRun: number;
    testsPassed: number;
    coverage?: string;
}
declare class PromptBuilder {
    private baseDir;
    constructor(baseDir: string);
    buildCoderPrompt(module: ModuleConfig, round: number, feedback: FeedbackReport | null): Promise<string>;
    buildValidatorPrompt(module: ModuleConfig, round: number, testResult: TestResult | null): Promise<string>;
    private loadTemplate;
}

interface ModuleResult {
    moduleId: string;
    approved: boolean;
    escalated: boolean;
    rounds: number;
    finalScore: number;
    blockedReason?: string;
}
interface OrchestratorConfig {
    projectDir: string;
    spec: DualForgeSpec;
    coderAgent: Agent;
    validatorAgent: Agent;
    onLog?: (level: 'info' | 'warn' | 'error' | 'success', message: string) => void;
    onSpinnerStart?: (message: string) => void;
    onSpinnerStop?: () => void;
}
declare class Orchestrator {
    private config;
    private stateManager;
    private feedbackManager;
    private promptBuilder;
    private rules;
    constructor(config: OrchestratorConfig);
    private log;
    private spinnerStart;
    private spinnerStop;
    run(skipApproved?: boolean): Promise<ModuleResult[]>;
    runModule(module: ModuleConfig): Promise<ModuleResult>;
    private mandatoryChecksPass;
    private runTests;
}

declare function topologicalSort(modules: ModuleConfig[]): ModuleConfig[];

declare class WorkspaceSecurityError extends Error {
    constructor(message: string);
}
declare function safeWorkspacePath(workspace: string, requested: string): string;
declare class SafeWorkspace {
    readonly root: string;
    constructor(root: string);
    read(requested: string): Promise<string>;
    write(requested: string, content: string): Promise<void>;
}

interface DualForgeConfig {
    validation_rules: Partial<ValidationRules>;
    coder: {
        provider?: string;
        model?: string;
        timeoutMs?: number;
        retries?: number;
        maxTokens?: number;
        baseUrl?: string;
    };
    validator: {
        model?: string;
        timeoutMs?: number;
    };
}
declare function loadConfig(baseDir: string): Promise<DualForgeConfig>;

export { type Agent, type AgentResult, type CodingAction, type CodingResponse, type DualForgeSpec, FeedbackManager, type FeedbackReport, GeminiAgent, GroqAgent, HuggingFaceAgent, type HuggingFaceAgentOptions, type ModuleConfig, type ModuleResult, type ModuleState, type ModuleStatus, OpenRouterAgent, Orchestrator, type OrchestratorConfig, type PipelineState, PromptBuilder, SafeWorkspace, SpecParseError, StateManager, type TestResult, type ValidationReport, type ValidationRules, WorkspaceSecurityError, loadConfig, parseSpec, parseSpecFile, safeWorkspacePath, topologicalSort };
