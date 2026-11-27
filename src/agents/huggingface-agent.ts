import { InferenceClient } from '@huggingface/inference'
import { readFile, readdir } from 'node:fs/promises'
import { safeWorkspacePath } from '../execution/safe-workspace.js'
import type { Agent, AgentResult } from './base-agent.js'

export type CodingAction =
  | { type: 'read_file'; path: string }
  | { type: 'list_files'; path?: string }
  | { type: 'create_file' | 'modify_file'; path: string; content: string }
  | { type: 'delete_file'; path: string }
  | { type: 'submit_for_testing' }

export interface CodingResponse { summary: string; actions: CodingAction[] }
export interface HuggingFaceAgentOptions { model?: string; timeoutMs?: number; retries?: number; maxSteps?: number; systemInstructions?: string }

const DEFAULT_SYSTEM = `You are DualForge's coding agent. Return ONLY valid JSON matching {"summary":string,"actions":CodingAction[]}. Never return shell commands. Use read_file/list_files actions to inspect context, then create_file/modify_file/delete_file actions. Paths are relative to the assigned workspace. Do not modify .dualforge control files.`

export class HuggingFaceAgent implements Agent {
  readonly name = 'huggingface-coder'
  private readonly client: InferenceClient
  private readonly model: string
  private readonly options: Required<HuggingFaceAgentOptions>

  constructor(options: HuggingFaceAgentOptions = {}) {
    const token = process.env.HF_TOKEN
    if (!token) throw new Error('HF_TOKEN is required for HuggingFaceAgent')
    this.client = new InferenceClient(token)
    this.model = options.model || process.env.HF_MODEL || ''
    if (!this.model) throw new Error('HF_MODEL is required for HuggingFaceAgent')
    this.options = {
      model: this.model,
      timeoutMs: options.timeoutMs ?? 120_000,
      retries: options.retries ?? 3,
      maxSteps: options.maxSteps ?? 5,
      systemInstructions: options.systemInstructions ?? DEFAULT_SYSTEM,
    }
  }

  async isAvailable(): Promise<boolean> { return Boolean(process.env.HF_TOKEN && this.model) }

  async execute(prompt: string, workingDir: string): Promise<AgentResult> {
    const started = Date.now()
    let current = prompt
    let summary = ''
    const changed: string[] = []
    try {
      for (let step = 0; step < this.options.maxSteps; step++) {
        const response = await this.request(current)
        const parsed = parseCodingResponse(response)
        const observations: string[] = []
        for (const action of parsed.actions) {
          if (action.type === 'read_file') {
            observations.push(`FILE ${action.path}:\n${await readFile(safeWorkspacePath(workingDir, action.path), 'utf8')}`)
          } else if (action.type === 'list_files') {
            const dir = safeWorkspacePath(workingDir, action.path ?? '.')
            observations.push(`FILES ${action.path ?? '.'}: ${await readdir(dir)}`)
          } else if (action.type === 'create_file' || action.type === 'modify_file') {
            const target = safeWorkspacePath(workingDir, action.path)
            const { mkdir, writeFile } = await import('node:fs/promises')
            const { dirname } = await import('node:path')
            await mkdir(dirname(target), { recursive: true })
            await writeFile(target, action.content, 'utf8')
            changed.push(action.path)
          } else if (action.type === 'delete_file') {
            throw new Error(`Deletion requires explicit host approval: ${action.path}`)
          } else if (action.type === 'submit_for_testing') {
            observations.push('Testing is controlled by the orchestrator and will run after the coding step.')
          }
        }
        summary = parsed.summary
        if (observations.length === 0) break
        current = `${prompt}\n\nControlled workspace observations from step ${step + 1}:\n${observations.join('\n\n')}\nApply only the remaining required changes and return JSON.`
      }
      return { success: true, output: summary, exitCode: 0, duration: Date.now() - started, filesChanged: [...new Set(changed)] }
    } catch (error) {
      return { success: false, output: error instanceof Error ? error.message : 'Hugging Face agent failed', exitCode: 1, duration: Date.now() - started, errorCode: 'HF_AGENT_FAILED', filesChanged: changed }
    }
  }

  private async request(prompt: string): Promise<string> {
    let lastError = 'Hugging Face request failed'
    for (let attempt = 0; attempt <= this.options.retries; attempt++) {
      try {
        const result = await this.client.chatCompletion({ model: this.model, messages: [{ role: 'system', content: this.options.systemInstructions }, { role: 'user', content: prompt }], max_tokens: 4000, temperature: 0.1 })
        const content = result.choices[0]?.message?.content
        if (typeof content !== 'string') throw new Error('Hugging Face returned no text response')
        return content
      } catch (error) {
        lastError = error instanceof Error ? error.message : lastError
        if (attempt < this.options.retries) await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * 2 ** attempt, 8000)))
      }
    }
    throw new Error(`Hugging Face request failed: ${lastError}`)
  }
}

export function parseCodingResponse(raw: string): CodingResponse {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1] ?? raw
  const value = JSON.parse(fenced) as Partial<CodingResponse>
  if (typeof value.summary !== 'string' || !Array.isArray(value.actions)) throw new Error('Invalid coding action response')
  for (const action of value.actions) {
    if (!action || typeof action !== 'object' || typeof action.type !== 'string') throw new Error('Invalid coding action')
    if (['read_file', 'create_file', 'modify_file', 'delete_file'].includes(action.type) && (!('path' in action) || typeof action.path !== 'string')) throw new Error('Coding action path is required')
    if (['create_file', 'modify_file'].includes(action.type) && (!('content' in action) || typeof action.content !== 'string')) throw new Error('Coding action content is required')
    if (!['read_file', 'list_files', 'create_file', 'modify_file', 'delete_file', 'submit_for_testing'].includes(action.type)) throw new Error(`Unsupported coding action: ${action.type}`)
  }
  return value as CodingResponse
}
