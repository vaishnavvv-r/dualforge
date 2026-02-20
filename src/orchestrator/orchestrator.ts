import { execa } from 'execa'
import type { Agent } from '../agents/base-agent.js'
import { PromptBuilder, type TestResult } from '../agents/prompt-builder.js'
import { FeedbackManager } from '../state/feedback-manager.js'
import { StateManager } from '../state/state-manager.js'
import type { DualForgeSpec, ModuleConfig, ValidationRules } from '../spec/spec-types.js'
import { topologicalSort } from './module-queue.js'

export interface ModuleResult {
  moduleId: string
  approved: boolean
  escalated: boolean
  rounds: number
  finalScore: number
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
    let round = 1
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
      this.spinnerStart(`[Claude Code] Implementing ${module.id} (Round ${round})`)
      const coderResult = await this.config.coderAgent.execute(coderPrompt, this.config.projectDir)
      this.spinnerStop()

      if (!coderResult.success) {
        this.log('error', `Coder failed for ${module.id} (Round ${round}): ${coderResult.output.slice(0, 200)}`)
      }

      // 4. Run tests
      const testResult = await this.runTests(module.path)

      // 5. Build validator prompt
      const validatorPrompt = await this.promptBuilder.buildValidatorPrompt(module, round, testResult)

      // 6. Run Validator
      this.spinnerStart(`[Gemini CLI] Validating ${module.id} (Round ${round})`)
      const validatorResult = await this.config.validatorAgent.execute(validatorPrompt, this.config.projectDir)
      this.spinnerStop()

      if (!validatorResult.success) {
        this.log('error', `Validator failed for ${module.id} (Round ${round}): ${validatorResult.output.slice(0, 200)}`)
      }

      // 7. Parse feedback
      const review = await this.feedbackManager.getLatestFeedback(module.id)
      const score = review?.score ?? 0
      const reviewApproved = review?.status === 'APPROVED'
      scores.push(score)

      // 8. Update state
      await this.stateManager.updateModule(module.id, {
        status: reviewApproved && score >= this.rules.approval_threshold ? 'approved' : 'in_progress',
        rounds: round,
        scores: [...scores],
      })

      // 9. Check approval
      if (score >= this.rules.approval_threshold && reviewApproved) {
        approved = true
        this.log('success', `${module.id} approved in round ${round} (score: ${score}/10)`)
      } else {
        this.log('warn', `${module.id} needs revision (score: ${score}/10, round ${round}/${this.rules.max_iterations})`)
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

  private async runTests(modulePath: string): Promise<TestResult> {
    try {
      const result = await execa('npm', ['test', '--', `--filter=${modulePath}`], {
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
