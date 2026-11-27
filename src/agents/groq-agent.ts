import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { safeWorkspacePath } from '../execution/safe-workspace.js'
import type { Agent, AgentResult } from './base-agent.js'
import { parseCodingResponse, type CodingAction } from './huggingface-agent.js'

export interface GroqAgentOptions { model?: string; timeoutMs?: number; retries?: number; maxSteps?: number; systemInstructions?: string }
const SYSTEM = 'You are DualForge coding agent. Return only JSON matching {"summary":string,"actions":CodingAction[]}. Never return shell commands. Use controlled file actions only and never modify .dualforge.'

export class GroqAgent implements Agent {
  readonly name = 'groq-coder'
  private readonly apiKey: string
  private readonly model: string
  private readonly options: Required<GroqAgentOptions>

  constructor(options: GroqAgentOptions = {}) {
    this.apiKey = process.env.GROQ_API_KEY ?? ''
    this.model = options.model || process.env.GROQ_MODEL || ''
    if (!this.apiKey) throw new Error('GROQ_API_KEY is required for GroqAgent')
    if (!this.model) throw new Error('GROQ_MODEL is required for GroqAgent')
    this.options = { model: this.model, timeoutMs: options.timeoutMs ?? 120000, retries: options.retries ?? 3, maxSteps: options.maxSteps ?? 5, systemInstructions: options.systemInstructions ?? SYSTEM }
  }

  async isAvailable(): Promise<boolean> { return Boolean(this.apiKey && this.model) }

  async execute(prompt: string, workingDir: string): Promise<AgentResult> {
    const started = Date.now(); const changed: string[] = []; let current = prompt; let summary = ''
    try {
      for (let step = 0; step < this.options.maxSteps; step++) {
        const parsed = parseCodingResponse(await this.request(current)); const observations: string[] = []
        for (const action of parsed.actions) {
          if (action.type === 'read_file') observations.push(`FILE ${action.path}:\n${await readFile(safeWorkspacePath(workingDir, action.path), 'utf8')}`)
          else if (action.type === 'list_files') observations.push(`FILES ${action.path ?? '.'}: ${await readdir(safeWorkspacePath(workingDir, action.path ?? '.'))}`)
          else if (action.type === 'create_file' || action.type === 'modify_file') {
            const target = safeWorkspacePath(workingDir, action.path); await mkdir(dirname(target), { recursive: true }); await writeFile(target, action.content, 'utf8'); changed.push(action.path)
          } else if (action.type === 'delete_file') throw new Error(`Deletion requires explicit host approval: ${action.path}`)
          else if (action.type === 'submit_for_testing') observations.push('Testing is controlled by the orchestrator.')
        }
        summary = parsed.summary
        if (!observations.length) break
        current = `${prompt}\n\nControlled workspace observations from step ${step + 1}:\n${observations.join('\n\n')}\nApply remaining changes and return JSON.`
      }
      return { success: true, output: summary, exitCode: 0, duration: Date.now() - started, filesChanged: [...new Set(changed)] }
    } catch (error) { return { success: false, output: error instanceof Error ? error.message : 'Groq agent failed', exitCode: 1, duration: Date.now() - started, errorCode: 'GROQ_AGENT_FAILED', filesChanged: changed } }
  }

  private async request(prompt: string): Promise<string> {
    let lastError = 'Groq request failed'
    for (let attempt = 0; attempt <= this.options.retries; attempt++) {
      const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), this.options.timeoutMs)
      try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: this.model, messages: [{ role: 'system', content: this.options.systemInstructions }, { role: 'user', content: prompt }], temperature: 0.1, max_tokens: 4000, response_format: { type: 'json_object' } }), signal: controller.signal })
        if (!response.ok) throw new Error(`Groq request failed (HTTP ${response.status})`)
        const body = await response.json() as { choices?: Array<{ message?: { content?: string } }> }
        const content = body.choices?.[0]?.message?.content
        if (typeof content !== 'string') throw new Error('Groq returned no text response')
        return content
      } catch (error) { lastError = error instanceof Error ? error.message : lastError; if (attempt < this.options.retries) await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * 2 ** attempt, 8000))) }
      finally { clearTimeout(timer) }
    }
    throw new Error(lastError)
  }
}
