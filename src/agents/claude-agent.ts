import { execa } from 'execa'
import type { Agent, AgentResult } from './base-agent.js'

const AGENT_TIMEOUT = 30 * 60 * 1000 // 30 minutes

export class ClaudeAgent implements Agent {
  name = 'claude-code'

  async isAvailable(): Promise<boolean> {
    try {
      await execa('claude', ['--version'])
      return true
    } catch {
      return false
    }
  }

  async execute(prompt: string, workingDir: string): Promise<AgentResult> {
    const startTime = Date.now()

    try {
      const result = await execa('claude', ['-p', prompt, '--dangerously-skip-permissions'], {
        cwd: workingDir,
        timeout: AGENT_TIMEOUT,
        reject: false,
      })

      return {
        success: result.exitCode === 0,
        output: result.stdout + (result.stderr ? `\n${result.stderr}` : ''),
        exitCode: result.exitCode ?? 1,
        duration: Date.now() - startTime,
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
