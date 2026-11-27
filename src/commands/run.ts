import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { parseSpecFile } from '../spec/spec-parser.js'
import { Orchestrator } from '../orchestrator/orchestrator.js'
import { HuggingFaceAgent } from '../agents/huggingface-agent.js'
import { GeminiAgent } from '../agents/gemini-agent.js'
import { detectClis, formatMissingClis } from '../utils/cli-detector.js'
import { logger } from '../utils/logger.js'
import { loadConfig } from '../config.js'
import { GroqAgent } from '../agents/groq-agent.js'
import { OpenRouterAgent } from '../agents/openrouter-agent.js'

export async function run(): Promise<void> {
  const cwd = process.cwd()
  const specPath = join(cwd, '.dualforge', 'spec.yaml')

  // Check spec exists
  if (!existsSync(specPath)) {
    logger.error('No spec found. Run "dualforge init" first.')
    process.exit(1)
  }

  // Check CLIs are installed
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

  // Parse spec
  logger.startSpinner('Parsing spec.yaml...')
  let spec
  try {
    spec = await parseSpecFile(specPath)
    logger.stopSpinner('Spec parsed successfully')
  } catch (error) {
    logger.failSpinner('Failed to parse spec.yaml')
    logger.error((error as Error).message)
    process.exit(1)
  }
  if (!spec) return

  // Run orchestrator
  logger.info(`Starting DualForge pipeline for "${spec.project.name}"`)
  logger.info(`Modules: ${spec.modules.map((m) => m.id).join(', ')}`)
  logger.info(`Max iterations per module: ${spec.validation_rules.max_iterations}`)
  logger.info(`Approval threshold: ${spec.validation_rules.approval_threshold}/10`)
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

  const results = await orchestrator.run()

  // Print summary
  logger.info('')
  logger.info('═══ Pipeline Summary ═══')
  const headers = ['Module', 'Status', 'Rounds', 'Score']
  const rows = results.map((r) => [
    r.moduleId,
    r.approved ? 'APPROVED' : r.escalated ? 'ESCALATED' : 'FAILED',
    String(r.rounds),
    r.finalScore ? `${r.finalScore}/10` : '-',
  ])
  logger.table(headers, rows)

  const allApproved = results.every((r) => r.approved)
  logger.info('')
  if (allApproved) {
    logger.success('All modules approved! Pipeline complete.')
  } else {
    const escalated = results.filter((r) => r.escalated).length
    logger.warn(`${escalated} module(s) need human review. Run "dualforge report <module>" to see feedback.`)
  }
}
