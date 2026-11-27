import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { safeWorkspacePath } from '../execution/safe-workspace.js'
import type { Agent, AgentResult } from './base-agent.js'
import { parseCodingResponse } from './huggingface-agent.js'

export interface OpenRouterAgentOptions { model?: string; baseUrl?: string; timeoutMs?: number; retries?: number; maxSteps?: number; maxTokens?: number; systemInstructions?: string }
const SYSTEM = 'You are DualForge coding agent. Return only JSON matching {"summary":string,"actions":CodingAction[]}. Never return shell commands. Use controlled file actions only and never modify .dualforge.'

export class OpenRouterAgent implements Agent {
  readonly name = 'openrouter-coder'
  private readonly apiKey: string
  private readonly model: string
  private readonly baseUrl: string
  private readonly options: Required<OpenRouterAgentOptions>

  constructor(options: OpenRouterAgentOptions = {}) {
    this.apiKey = process.env.OPENROUTER_API_KEY ?? ''
    this.model = options.model || process.env.OPENROUTER_MODEL || ''
    this.baseUrl = (options.baseUrl || process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, '')
    if (!this.apiKey) throw new Error('OPENROUTER_API_KEY is required for OpenRouterAgent')
    if (!this.model) throw new Error('OPENROUTER_MODEL is required for OpenRouterAgent')
    this.options = { model: this.model, baseUrl: this.baseUrl, timeoutMs: options.timeoutMs ?? 120000, retries: options.retries ?? 3, maxSteps: options.maxSteps ?? 5, maxTokens: options.maxTokens ?? Number(process.env.OPENROUTER_MAX_TOKENS ?? 8192), systemInstructions: options.systemInstructions ?? SYSTEM }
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
          else if (action.type === 'create_file' || action.type === 'modify_file') { const target = safeWorkspacePath(workingDir, action.path); await mkdir(dirname(target), { recursive: true }); await writeFile(target, action.content, 'utf8'); changed.push(action.path) }
          else if (action.type === 'delete_file') throw new Error(`Deletion requires explicit host approval: ${action.path}`)
          else if (action.type === 'submit_for_testing') observations.push('Testing is controlled by the orchestrator.')
        }
        summary = parsed.summary
        if (!observations.length) break
        current = `${prompt}\n\nControlled workspace observations from step ${step + 1}:\n${observations.join('\n\n')}\nApply remaining changes and return JSON.`
      }
      return { success: true, output: summary, exitCode: 0, duration: Date.now() - started, filesChanged: [...new Set(changed)] }
    } catch (error) { return { success: false, output: error instanceof Error ? error.message : 'OpenRouter agent failed', exitCode: 1, duration: Date.now() - started, errorCode: 'OPENROUTER_AGENT_FAILED', filesChanged: changed } }
  }

  private async request(prompt: string): Promise<string> {
    let lastError = 'OpenRouter request failed'
    for (let attempt = 0; attempt <= this.options.retries; attempt++) {
      const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), this.options.timeoutMs)
      try {
        const response = await fetch(`${this.options.baseUrl}/chat/completions`, { method: 'POST', headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json', 'HTTP-Referer': process.env.OPENROUTER_SITE_URL ?? 'https://github.com/vaishnavvv-r/dualforge', 'X-Title': 'DualForge' }, body: JSON.stringify({ model: this.model, stream: false, messages: [{ role: 'system', content: this.options.systemInstructions }, { role: 'user', content: prompt }], temperature: 0.1, max_tokens: this.options.maxTokens }), signal: controller.signal })
        this.debugResponse(response.status, this.model)
        if (!response.ok) {
          const message = await response.text().catch(() => '')
          const suffix = message.length > 200 ? message.slice(0, 200) : message
          if (response.status === 401) throw new Error('OpenRouter authentication failed. Check OPENROUTER_API_KEY.')
          if (response.status === 402) throw new Error('OpenRouter request requires credits or the selected model is unavailable on the free tier.')
          if (response.status === 404) throw new Error(`OpenRouter model or endpoint not found. Check OPENROUTER_MODEL.${suffix ? ` ${suffix}` : ''}`)
          if (response.status === 429) throw new Error('OpenRouter rate limit reached. Wait and retry, or choose another available free model.')
          if (response.status >= 500) throw new Error(`OpenRouter provider unavailable (HTTP ${response.status}).`)
          throw new Error(`OpenRouter request failed (HTTP ${response.status}).${suffix ? ` ${suffix}` : ''}`)
        }
        const body = await response.json() as OpenRouterResponse
        this.debugBody(body)
        if (body.error) throw new Error(`OpenRouter API error${body.error.code ? ` (${body.error.code})` : ''}: ${body.error.message}`)
        const choice = body.choices?.[0]
        if (choice?.error) throw new Error(`OpenRouter choice error${choice.error.code ? ` (${choice.error.code})` : ''}: ${choice.error.message}`)
        const content = choice?.message?.content
        if (typeof content === 'string' && content.trim()) return content
        if (Array.isArray(content)) {
          const text = content.filter((part): part is { type?: string; text?: string } => Boolean(part && typeof part === 'object')).map((part) => part.text ?? '').join('')
          if (text.trim()) return text
        }
        const finishReason = choice?.finish_reason
        const nativeFinishReason = choice?.native_finish_reason
        const reasoningTokens = body.usage?.completion_tokens_details?.reasoning_tokens
        const reasoningNote = reasoningTokens ? `; reasoning tokens: ${reasoningTokens}` : ''
        throw new Error(`OpenRouter returned an empty response${finishReason ? ` (finish reason: ${finishReason}` : ''}${nativeFinishReason ? `${finishReason ? ', ' : ' ('}native finish reason: ${nativeFinishReason}` : ''}${finishReason ? ')' : nativeFinishReason ? ')' : ''}${reasoningNote}. Reasoning is not treated as source code; increase OPENROUTER_MAX_TOKENS or choose a coding model.`)
      } catch (error) {
        lastError = error instanceof Error ? error.message : lastError
        const retryable = /429|5\d\d|timeout|network|fetch|empty response|reasoning tokens/i.test(lastError)
        if (attempt < this.options.retries && retryable) await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * 2 ** attempt, 8000)))
        else if (!retryable) break
      } finally { clearTimeout(timer) }
    }
    throw new Error(lastError)
  }

  private debugResponse(status: number, model: string): void {
    if (process.env.OPENROUTER_DEBUG === 'true') console.error(`[OpenRouter debug] status=${status} model=${model}`)
  }

  private debugBody(body: OpenRouterResponse): void {
    if (process.env.OPENROUTER_DEBUG !== 'true') return
    const choice = body.choices?.[0]
    console.error('[OpenRouter debug]', JSON.stringify({
      topLevelError: body.error ? { code: body.error.code, message: body.error.message } : undefined,
      choiceCount: body.choices?.length ?? 0,
      choiceError: choice?.error ? { code: choice.error.code, message: choice.error.message } : undefined,
      finishReason: choice?.finish_reason,
      nativeFinishReason: choice?.native_finish_reason,
      hasContent: typeof choice?.message?.content === 'string' ? Boolean(choice.message.content.trim()) : Array.isArray(choice?.message?.content),
      hasReasoning: Boolean(choice?.message?.reasoning),
      usage: body.usage,
    }))
  }
}

interface OpenRouterResponse {
  error?: { code?: string | number; message: string }
  choices?: Array<{ finish_reason?: string | null; native_finish_reason?: string | null; error?: { code?: string | number; message: string }; message?: { content?: unknown; reasoning?: unknown } }>
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number; completion_tokens_details?: { reasoning_tokens?: number } }
}
