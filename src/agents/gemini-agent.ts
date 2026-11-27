import { execa } from 'execa'
import type { Agent, AgentResult, ValidationReport } from './base-agent.js'

const AGENT_TIMEOUT = 30 * 60 * 1000 // 30 minutes

export class GeminiAgent implements Agent {
  name = 'gemini-cli'

  async isAvailable(): Promise<boolean> {
    try {
      await execa('gemini', ['--version'])
      return true
    } catch {
      return false
    }
  }

  async execute(prompt: string, workingDir: string): Promise<AgentResult> {
    const startTime = Date.now()

    try {
      const result = await execa('gemini', ['-p', prompt, '--yolo'], {
        cwd: workingDir,
        timeout: AGENT_TIMEOUT,
        reject: false,
      })

      return {
        success: result.exitCode === 0,
        output: result.stdout + (result.stderr ? `\n${result.stderr}` : ''),
        exitCode: result.exitCode ?? 1,
        duration: Date.now() - startTime,
        validationReport: parseValidationReport(result.stdout),
      }
    } catch (error) {
      const err = error as Error & { timedOut?: boolean }
      return {
        success: false,
        output: err.timedOut
          ? 'Agent timed out after 30 minutes'
          : `Agent crashed: ${err.message}`,
        exitCode: 1,
        duration: Date.now() - startTime,
      }
    }
  }
}

export function parseValidationReport(raw: string): ValidationReport | undefined {
  const candidate = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1] ?? raw.trim()
  try {
    const value = JSON.parse(candidate) as Partial<ValidationReport>
    if (typeof value.score !== 'number' || value.score < 0 || value.score > 10 || typeof value.approved !== 'boolean' || typeof value.reason !== 'string') return undefined
    const list = (input: unknown): input is string[] => Array.isArray(input) && input.every((item) => typeof item === 'string')
    if (!list(value.issues) || !list(value.missingRequirements) || !list(value.securityIssues) || !list(value.suggestions)) return undefined
    return value as ValidationReport
  } catch {
    return undefined
  }
}
