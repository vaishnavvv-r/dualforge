import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { OpenRouterAgent } from './openrouter-agent.js'

describe('OpenRouterAgent', () => {
  const originalKey = process.env.OPENROUTER_API_KEY
  const originalModel = process.env.OPENROUTER_MODEL
  const originalDebug = process.env.OPENROUTER_DEBUG
  afterEach(() => {
    vi.restoreAllMocks()
    if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY = originalKey
    if (originalModel === undefined) delete process.env.OPENROUTER_MODEL; else process.env.OPENROUTER_MODEL = originalModel
    if (originalDebug === undefined) delete process.env.OPENROUTER_DEBUG; else process.env.OPENROUTER_DEBUG = originalDebug
  })

  it('parses a successful action response without calling a real provider', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    process.env.OPENROUTER_MODEL = 'test/model:free'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ summary: 'No changes needed', actions: [] }) } }] }), { status: 200, headers: { 'content-type': 'application/json' } })))
    const dir = await mkdtemp(join(tmpdir(), 'dualforge-openrouter-'))
    try {
      const result = await new OpenRouterAgent().execute('Implement the module', dir)
      expect(result.success).toBe(true)
      expect(result.output).toBe('No changes needed')
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/chat/completions'), expect.objectContaining({ method: 'POST' }))
    } finally { await rm(dir, { recursive: true, force: true }) }
  })

  it('returns a useful authentication error', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    process.env.OPENROUTER_MODEL = 'test/model:free'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('unauthorized', { status: 401 })))
    const result = await new OpenRouterAgent({ retries: 0 }).execute('test', process.cwd())
    expect(result.success).toBe(false)
    expect(result.output).toContain('authentication failed')
  })

  it('rejects an empty provider response', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    process.env.OPENROUTER_MODEL = 'test/model:free'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: {} }] }), { status: 200 })))
    const result = await new OpenRouterAgent({ retries: 0 }).execute('test', process.cwd())
    expect(result.success).toBe(false)
    expect(result.output).toContain('empty response')
  })

  it('does not treat reasoning-only output as source code', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    process.env.OPENROUTER_MODEL = 'test/model:free'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ finish_reason: 'length', native_finish_reason: 'length', message: { content: null, reasoning: 'I should edit a file' } }], usage: { completion_tokens: 8192, completion_tokens_details: { reasoning_tokens: 8192 } } }), { status: 200 })))
    const result = await new OpenRouterAgent({ retries: 0 }).execute('test', process.cwd())
    expect(result.success).toBe(false)
    expect(result.output).toContain('Reasoning is not treated as source code')
    expect(result.output).toContain('reasoning tokens: 8192')
  })

  it('handles a top-level API error returned with HTTP 200', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    process.env.OPENROUTER_MODEL = 'test/model:free'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: 'provider_error', message: 'provider unavailable' } }), { status: 200 })))
    const result = await new OpenRouterAgent({ retries: 0 }).execute('test', process.cwd())
    expect(result.success).toBe(false)
    expect(result.output).toContain('provider_error')
  })

  it('handles a malformed response without throwing from execute', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    process.env.OPENROUTER_MODEL = 'test/model:free'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '{not-json' } }] }), { status: 200 })))
    const result = await new OpenRouterAgent({ retries: 0 }).execute('test', process.cwd())
    expect(result.success).toBe(false)
    expect(result.output).toMatch(/JSON|property name/i)
  })

  it('retries an empty response with exponential retry bounded by configuration', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    process.env.OPENROUTER_MODEL = 'test/model:free'
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: {} }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ summary: 'ok', actions: [] }) } }] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await new OpenRouterAgent({ retries: 1 }).execute('test', process.cwd())
    expect(result.success).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
