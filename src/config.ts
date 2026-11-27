import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { parse as parseYaml } from 'yaml'
import type { ValidationRules } from './spec/spec-types.js'

export interface DualForgeConfig { validation_rules: Partial<ValidationRules>; coder: { provider?: string; model?: string; timeoutMs?: number; retries?: number; maxTokens?: number; baseUrl?: string }; validator: { model?: string; timeoutMs?: number } }

export async function loadConfig(baseDir: string): Promise<DualForgeConfig> {
  const path = join(baseDir, '.dualforge', 'config.yaml')
  if (!existsSync(path)) return { validation_rules: {}, coder: { provider: process.env.CODER_PROVIDER, model: undefined, baseUrl: process.env.OPENROUTER_BASE_URL }, validator: {} }
  const raw = parseYaml(await readFile(path, 'utf8')) as Record<string, unknown>
  const coder = (raw.coder ?? {}) as Record<string, unknown>
  const pipeline = (raw.pipeline ?? {}) as Record<string, unknown>
  const validator = (raw.validator ?? {}) as Record<string, unknown>
  const value = (key: string, fallback: unknown) => pipeline[key] ?? fallback
  return { coder: { provider: process.env.CODER_PROVIDER ?? (typeof coder.agent === 'string' ? coder.agent : undefined), model: typeof coder.model === 'string' ? coder.model : undefined, baseUrl: process.env.OPENROUTER_BASE_URL, maxTokens: Number(process.env.OPENROUTER_MAX_TOKENS ?? 8192), timeoutMs: Number(coder.timeout ?? 120000), retries: Number(coder.retries ?? 3) }, validator: { model: typeof validator.model === 'string' ? validator.model : undefined, timeoutMs: Number(validator.timeout ?? 1800000) }, validation_rules: {
    max_iterations: Number(value('max_iterations', 5)),
    approval_threshold: Number(value('approval_threshold', 8)),
    required_checks: Array.isArray(value('required_checks', [])) ? value('required_checks', []) as string[] : [],
    test_command: typeof value('test_command', undefined) === 'string' ? value('test_command', undefined) as string : undefined,
    typecheck_command: typeof value('typecheck_command', undefined) === 'string' ? value('typecheck_command', undefined) as string : undefined,
    lint_command: typeof value('lint_command', undefined) === 'string' ? value('lint_command', undefined) as string : undefined,
    security_command: typeof value('security_command', undefined) === 'string' ? value('security_command', undefined) as string : undefined,
    execution_timeout: Number(value('execution_timeout', coder.timeout ?? 300000)),
    allowed_commands: Array.isArray(value('allowed_commands', [])) ? value('allowed_commands', []) as string[] : undefined,
  } }
}
