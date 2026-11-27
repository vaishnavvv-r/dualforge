import { execa } from 'execa'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Agent } from '../agents/base-agent.js'
import { PromptBuilder, type TestResult } from '../agents/prompt-builder.js'
import { FeedbackManager } from '../state/feedback-manager.js'
import { StateManager } from '../state/state-manager.js'
import type { DualForgeSpec, ModuleConfig, ValidationRules } from '../spec/spec-types.js'
import { topologicalSort } from './module-queue.js'
import { runQualityGates, type QualityGateResult } from './quality-gates.js'

export interface ModuleResult {
  moduleId: string
  approved: boolean
  escalated: boolean
  rounds: number
  finalScore: number
  blockedReason?: string
}

export interface OrchestratorConfig {
  projectDir: string
  spec: DualForgeSpec
  coderAgent: Agent
  validatorAgent: Agent
  onLog?: (level: 'info' | 'warn' | 'error' | 'success', message: string) => void
  onSpinnerStart?: (message: string) => void
  onSpinnerStop?: () => void
}

export class Orchestrator {
  private config: OrchestratorConfig
  private stateManager: StateManager
  private feedbackManager: FeedbackManager
  private promptBuilder: PromptBuilder
  private rules: ValidationRules

  constructor(config: OrchestratorConfig) {
    this.config = config
    this.stateManager = new StateManager(config.projectDir)
    this.feedbackManager = new FeedbackManager(config.projectDir)
    this.promptBuilder = new PromptBuilder(config.projectDir)
    this.rules = config.spec.validation_rules
  }

  private log(level: 'info' | 'warn' | 'error' | 'success', message: string) {
    this.config.onLog?.(level, message)
  }

  private spinnerStart(message: string) {
    this.config.onSpinnerStart?.(message)
  }

  private spinnerStop() {
    this.config.onSpinnerStop?.()
  }

  async run(skipApproved = false): Promise<ModuleResult[]> {
    const sortedModules = topologicalSort(this.config.spec.modules)
    const results: ModuleResult[] = []

    if (!await this.stateManager.exists()) {
      await this.stateManager.initialize(this.config.spec)
    }

    for (const mod of sortedModules) {
      const state = await this.stateManager.load()
      const blockedDependency = mod.depends_on.find((dep) => state.modules[dep]?.status !== 'approved')
      if (blockedDependency) {
        const reason = `Dependency "${blockedDependency}" is not approved`
        await this.stateManager.updateModule(mod.id, { status: 'failed', failure_reason: reason })
        results.push({ moduleId: mod.id, approved: false, escalated: false, rounds: 0, finalScore: 0, blockedReason: reason })
        this.log('error', `${mod.id} blocked: ${reason}`)
        continue
      }
      if (skipApproved) {
        const modState = await this.stateManager.getModuleState(mod.id)
        if (modState.status === 'approved') {
          this.log('info', `Skipping already-approved module: ${mod.id}`)
          results.push({
            moduleId: mod.id,
            approved: true,
            escalated: false,
            rounds: modState.rounds,
            finalScore: modState.scores[modState.scores.length - 1] ?? 0,
          })
          continue
        }
      }

      const result = await this.runModule(mod)
      results.push(result)

      if (result.escalated) {
        this.log('warn', `Module ${mod.id} was escalated. Continuing to next module.`)
      }
    }

    return results
  }

  async runModule(module: ModuleConfig): Promise<ModuleResult> {
    const prior = await this.stateManager.getModuleState(module.id)
    let round = prior.status === 'in_progress' ? Math.max(1, prior.rounds + 1) : 1
    let approved = false
    const scores: number[] = []

    await this.stateManager.updateModule(module.id, { status: 'in_progress' })

    while (!approved && round <= this.rules.max_iterations) {
      await this.stateManager.setCurrentModule(module.id, round)

      // 1. Get previous feedback (if round > 1)
      const feedback = round > 1
        ? await this.feedbackManager.getLatestFeedback(module.id)
        : null

      // 2. Build coder prompt
      const coderPrompt = await this.promptBuilder.buildCoderPrompt(module, round, feedback)

      // 3. Run Coder
      this.spinnerStart(`[${this.config.coderAgent.name}] Implementing ${module.id} (Round ${round})`)
      const coderResult = await this.config.coderAgent.execute(coderPrompt, this.config.projectDir)
      this.spinnerStop()

      if (!coderResult.success) {
        this.log('error', `Coder failed for ${module.id} (Round ${round}): ${coderResult.output.slice(0, 200)}`)
        await this.stateManager.updateModule(module.id, { status: 'failed', rounds: round, failure_reason: 'Coding agent failed' })
        return { moduleId: module.id, approved: false, escalated: false, rounds: round, finalScore: 0 }
      }

      // 4. Run tests
      const testResult = await this.runTests(module.path)
      const qualityGates = await runQualityGates(this.rules, this.config.projectDir)
      const testsGate = qualityGates.find((gate) => gate.name === 'tests_pass' || gate.name === 'unit_tests')
      if (testsGate) testResult.passed = testResult.passed && testsGate.passed

      // 5. Build validator prompt
      const validatorPrompt = await this.promptBuilder.buildValidatorPrompt(module, round, testResult)

      // 6. Run Validator
      this.spinnerStart(`[Gemini CLI] Validating ${module.id} (Round ${round})`)
      const validatorResult = await this.config.validatorAgent.execute(validatorPrompt, this.config.projectDir)
      this.spinnerStop()

      if (!validatorResult.success) {
        this.log('error', `Validator failed for ${module.id} (Round ${round}): ${validatorResult.output.slice(0, 200)}`)
        await this.stateManager.updateModule(module.id, { status: 'failed', rounds: round, failure_reason: 'Validation agent failed' })
        return { moduleId: module.id, approved: false, escalated: false, rounds: round, finalScore: 0 }
      }

      // 7. Parse feedback
      const reportContent = await this.feedbackManager.readFeedback(module.id, round)
      const review = reportContent ? this.feedbackManager.parseFeedback(module.id, round, reportContent) : null
      const score = review?.score ?? 0
      const reviewApproved = review?.valid === true && review.status === 'APPROVED'
      scores.push(score)
      const mandatoryChecksPass = this.mandatoryChecksPass(testResult, qualityGates, review)

      // 8. Update state
      await this.stateManager.updateModule(module.id, {
        status: reviewApproved && mandatoryChecksPass && score >= this.rules.approval_threshold ? 'approved' : 'in_progress',
        rounds: round,
        scores: [...scores],
        last_execution: { coder: coderResult.success ? 'success' : 'failed', validator: validatorResult.success ? 'success' : 'failed', tests: mandatoryChecksPass, at: new Date().toISOString() },
      })

      // 9. Check approval
      if (score >= this.rules.approval_threshold && reviewApproved && mandatoryChecksPass) {
        approved = true
        this.log('success', `${module.id} approved in round ${round} (score: ${score}/10)`)
      } else {
        this.log('warn', `${module.id} needs revision (score: ${score}/10, round ${round}/${this.rules.max_iterations}; quality gates: ${mandatoryChecksPass ? 'passed' : 'failed'})`)
        round++
      }
    }

    if (!approved) {
      this.log('error', `${module.id} not approved after ${this.rules.max_iterations} rounds`)
      await this.stateManager.updateModule(module.id, { status: 'escalated' })
      return {
        moduleId: module.id,
        approved: false,
        escalated: true,
        rounds: round - 1,
        finalScore: scores[scores.length - 1] ?? 0,
      }
    }

    return {
      moduleId: module.id,
      approved: true,
      escalated: false,
      rounds: round,
      finalScore: scores[scores.length - 1] ?? 0,
    }
  }

  private mandatoryChecksPass(testResult: TestResult, gates: QualityGateResult[], review: { status: string; valid?: boolean } | null): boolean {
    for (const check of this.rules.required_checks) {
      if (check === 'tests_pass' && !testResult.passed) return false
      if (check === 'no_critical_issues' && review?.status !== 'APPROVED') return false
      const gate = gates.find((item) => item.name === check)
      if (gate && !gate.passed) return false
      if (!gate && !['tests_pass', 'no_critical_issues'].includes(check)) return false
    }
    return true
  }

  private async runTests(modulePath: string): Promise<TestResult> {
    try {
      if (!this.rules.test_command && !existsSync(join(this.config.projectDir, 'package.json'))) {
        return { passed: true, output: 'No configured test command or package manifest; test gate not applicable.', testsRun: 0, testsPassed: 0 }
      }
      const configured = this.rules.test_command ?? 'npm test -- --run'
      const [command, ...args] = configured.split(/\s+/)
      const result = await execa(command, args, {
        cwd: this.config.projectDir,
        reject: false,
        timeout: 5 * 60 * 1000, // 5 minute timeout for tests
      })

      const output = result.stdout + '\n' + result.stderr
      const passMatch = output.match(/(\d+)\s+passed/i)
      const failMatch = output.match(/(\d+)\s+failed/i)
      const passed = parseInt(passMatch?.[1] ?? '0', 10)
      const failed = parseInt(failMatch?.[1] ?? '0', 10)
      const coverageMatch = output.match(/Coverage:\s*([\d.]+%)/i)

      return {
        passed: result.exitCode === 0,
        output,
        testsRun: passed + failed,
        testsPassed: passed,
        coverage: coverageMatch?.[1],
      }
    } catch {
      return {
        passed: false,
        output: 'Failed to run tests',
        testsRun: 0,
        testsPassed: 0,
      }
    }
  }
}
