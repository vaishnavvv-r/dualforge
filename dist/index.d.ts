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
}
interface PipelineState {
    project: string;
    started_at: string;
    current_module: string | null;
    current_round: number;
    modules: Record<string, ModuleState>;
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
}

interface FeedbackReport {
    moduleId: string;
    round: number;
    score: number;
    status: 'APPROVED' | 'NEEDS_REVISION';
    content: string;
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
}
interface Agent {
    name: string;
    execute(prompt: string, workingDir: string): Promise<AgentResult>;
    isAvailable(): Promise<boolean>;
}

declare class ClaudeAgent implements Agent {
    name: string;
    isAvailable(): Promise<boolean>;
    execute(prompt: string, workingDir: string): Promise<AgentResult>;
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
    private runTests;
}

declare function topologicalSort(modules: ModuleConfig[]): ModuleConfig[];

export { type Agent, type AgentResult, ClaudeAgent, type DualForgeSpec, FeedbackManager, type FeedbackReport, GeminiAgent, type ModuleConfig, type ModuleResult, type ModuleState, type ModuleStatus, Orchestrator, type OrchestratorConfig, type PipelineState, PromptBuilder, SpecParseError, StateManager, type TestResult, type ValidationRules, parseSpec, parseSpecFile, topologicalSort };
