import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { parseSpecFile } from '../spec/spec-parser.js'
import { StateManager } from '../state/state-manager.js'
import { Orchestrator } from '../orchestrator/orchestrator.js'
import { HuggingFaceAgent } from '../agents/huggingface-agent.js'
import { GeminiAgent } from '../agents/gemini-agent.js'
import { detectClis, formatMissingClis } from '../utils/cli-detector.js'
import { logger } from '../utils/logger.js'
import { loadConfig } from '../config.js'
import { GroqAgent } from '../agents/groq-agent.js'
import { OpenRouterAgent } from '../agents/openrouter-agent.js'

export async function resume(): Promise<void> {
  const cwd = process.cwd()
  const specPath = join(cwd, '.dualforge', 'spec.yaml')
  const stateManager = new StateManager(cwd)

  // Check state exists
  if (!await stateManager.exists()) {
    logger.error('No pipeline state found. Run "dualforge run" first.')
    process.exit(1)
  }

  // Check spec exists
  if (!existsSync(specPath)) {
    logger.error('No spec found. Run "dualforge init" first.')
    process.exit(1)
  }

  // Check CLIs
  const cliStatus = await detectClis()
  const missingClis = formatMissingClis(cliStatus)
  if (missingClis.length > 0) {
    for (const msg of missingClis) {
      logger.error(msg)
    }
    process.exit(1)
  }

  // Parse spec
  const spec = await parseSpecFile(specPath)

  // Check state to find where to resume
  const state = await stateManager.load()
  const pendingModules = Object.entries(state.modules)
    .filter(([_, mod]) => mod.status !== 'approved')
    .map(([id]) => id)

  if (pendingModules.length === 0) {
    logger.success('All modules are already approved! Nothing to resume.')
    return
  }

  logger.info(`Resuming pipeline for "${spec.project.name}"`)
  logger.info(`Modules to process: ${pendingModules.join(', ')}`)
  logger.info('')

  const configured = await loadConfig(cwd)
  const coderAgent = configured.coder.provider === 'groq' ? new GroqAgent({ model: configured.coder.model, timeoutMs: configured.coder.timeoutMs, retries: configured.coder.retries }) : configured.coder.provider === 'openrouter' ? new OpenRouterAgent({ model: configured.coder.model, baseUrl: configured.coder.baseUrl, maxTokens: configured.coder.maxTokens, timeoutMs: configured.coder.timeoutMs, retries: configured.coder.retries }) : new HuggingFaceAgent({ model: configured.coder.model, timeoutMs: configured.coder.timeoutMs, retries: configured.coder.retries })
  const orchestrator = new Orchestrator({
    projectDir: cwd,
    spec: { ...spec, validation_rules: { ...spec.validation_rules, ...configured.validation_rules, required_checks: configured.validation_rules.required_checks?.length ? configured.validation_rules.required_checks : spec.validation_rules.required_checks } },
    coderAgent,
    validatorAgent: new GeminiAgent(),
    onLog: (level, message) => logger[level](message),
    onSpinnerStart: (msg) => logger.startSpinner(msg),
    onSpinnerStop: () => logger.stopSpinner(),
  })

  const results = await orchestrator.run(true) // skipApproved = true

  // Print summary
  logger.info('')
  logger.info('═══ Resume Summary ═══')
  const headers = ['Module', 'Status', 'Rounds', 'Score']
  const rows = results.map((r) => [
    r.moduleId,
    r.approved ? 'APPROVED' : r.escalated ? 'ESCALATED' : 'FAILED',
    String(r.rounds),
    r.finalScore ? `${r.finalScore}/10` : '-',
  ])
  logger.table(headers, rows)
}
