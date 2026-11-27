import { execa } from 'execa'
import { basename } from 'node:path'

export interface QualityGateResult {
  name: string
  passed: boolean
  duration: number
  output: string
  error?: string
}

const DEFAULT_TIMEOUT = 5 * 60 * 1000

export async function runQualityGates(rules: {
  required_checks: string[]
  test_command?: string
  typecheck_command?: string
  lint_command?: string
  security_command?: string
  execution_timeout?: number
  allowed_commands?: string[]
}, cwd: string): Promise<QualityGateResult[]> {
  const commands: Record<string, string | undefined> = {
    tests_pass: rules.test_command,
    unit_tests: rules.test_command,
    typecheck: rules.typecheck_command,
    lint: rules.lint_command,
    security: rules.security_command,
    dependency_audit: rules.security_command,
  }
  const results: QualityGateResult[] = []
  for (const name of rules.required_checks) {
    if (name === 'no_critical_issues') continue
    const command = commands[name]
    if (!command) {
      if (name === 'tests_pass' || name === 'unit_tests') continue
      results.push({ name, passed: false, duration: 0, output: '', error: `No command configured for required check: ${name}` })
      continue
    }
    const executable = basename(command.trim().split(/\s+/)[0])
    if (rules.allowed_commands && !rules.allowed_commands.includes(executable)) {
      results.push({ name, passed: false, duration: 0, output: '', error: `Command is not allowlisted: ${executable}` })
      continue
    }
    const started = Date.now()
    try {
      const result = await execaCommandSafe(command, cwd, rules.execution_timeout ?? DEFAULT_TIMEOUT)
      results.push({ name, passed: result.exitCode === 0, duration: Date.now() - started, output: limitOutput(result.stdout + (result.stderr ? `\n${result.stderr}` : '')) })
    } catch (error) {
      results.push({ name, passed: false, duration: Date.now() - started, output: '', error: error instanceof Error ? error.message : 'Quality gate failed' })
    }
  }
  return results
}

async function execaCommandSafe(command: string, cwd: string, timeout: number) {
  const [file, ...args] = command.trim().split(/\s+/)
  return execa(file, args, { cwd, timeout, reject: false })
}

function limitOutput(output: string): string { return output.length > 20000 ? `${output.slice(0, 20000)}\n[output truncated]` : output }
