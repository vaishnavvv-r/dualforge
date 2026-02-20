import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PromptBuilder } from './prompt-builder.js'
import type { ModuleConfig } from '../spec/spec-types.js'
import type { FeedbackReport } from '../state/feedback-manager.js'
import type { Agent, AgentResult } from './base-agent.js'

const mockModule: ModuleConfig = {
  id: 'backend-core',
  name: 'Backend Core',
  path: 'src/backend/core/',
  depends_on: [],
  description: 'Entity definitions, use cases, business rules',
  deliverables: [
    'User, Task, Project entities',
    'CreateTask, AssignTask, CompleteTask use cases',
    'Business rule validation',
  ],
  test_requirements: [
    'Unit test each use case',
    'Edge cases: empty inputs, invalid states',
  ],
}

describe('PromptBuilder', () => {
  let tmpDir: string
  let promptBuilder: PromptBuilder

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'dualforge-test-'))
    promptBuilder = new PromptBuilder(tmpDir)
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true })
  })

  it('should generate correct coder prompt for round 1', async () => {
    const prompt = await promptBuilder.buildCoderPrompt(mockModule, 1, null)

    expect(prompt).toContain('Coder agent')
    expect(prompt).toContain('## Module: backend-core')
    expect(prompt).toContain('Entity definitions, use cases, business rules')
    expect(prompt).toContain('src/backend/core/')
    expect(prompt).toContain('## Deliverables')
    expect(prompt).toContain('User, Task, Project entities')
    expect(prompt).toContain('## Test Requirements')
    expect(prompt).toContain('Unit test each use case')
    expect(prompt).toContain('## Instructions')
    expect(prompt).not.toContain('Feedback From Validator')
  })

  it('should include feedback in coder prompt for round 2+', async () => {
    const feedback: FeedbackReport = {
      moduleId: 'backend-core',
      round: 1,
      score: 6,
      status: 'NEEDS_REVISION',
      content: '### Critical Issues\n- Missing error handling in CreateTask use case',
    }

    const prompt = await promptBuilder.buildCoderPrompt(mockModule, 2, feedback)

    expect(prompt).toContain('## Feedback From Validator (Round 1, Score: 6/10)')
    expect(prompt).toContain('Missing error handling in CreateTask use case')
    expect(prompt).toContain('FIX ALL CRITICAL ISSUES')
  })

  it('should generate correct validator prompt with test results', async () => {
    const testResult = {
      passed: true,
      output: 'All tests passed',
      testsRun: 12,
      testsPassed: 12,
      coverage: '84%',
    }

    const prompt = await promptBuilder.buildValidatorPrompt(mockModule, 1, testResult)

    expect(prompt).toContain('Validator agent')
    expect(prompt).toContain('## Module: backend-core')
    expect(prompt).toContain('## What Was Required')
    expect(prompt).toContain('User, Task, Project entities')
    expect(prompt).toContain('## Test Results')
    expect(prompt).toContain('12/12 tests passed')
    expect(prompt).toContain('Coverage: 84%')
    expect(prompt).toContain('## Your Job')
    expect(prompt).toContain('## Score: X/10')
    expect(prompt).toContain(`backend-core-r1.md`)
  })

  it('should include test failure output in validator prompt', async () => {
    const testResult = {
      passed: false,
      output: 'FAIL: test_create_task expected 200 got 500',
      testsRun: 12,
      testsPassed: 10,
    }

    const prompt = await promptBuilder.buildValidatorPrompt(mockModule, 1, testResult)

    expect(prompt).toContain('10/12 tests passed')
    expect(prompt).toContain('### Test Output')
    expect(prompt).toContain('FAIL: test_create_task expected 200 got 500')
  })

  it('should use custom CODER.md template if present', async () => {
    const promptsDir = join(tmpDir, '.dualforge', 'prompts')
    await mkdir(promptsDir, { recursive: true })
    await writeFile(join(promptsDir, 'CODER.md'), 'Custom Coder Instructions Here', 'utf-8')

    const prompt = await promptBuilder.buildCoderPrompt(mockModule, 1, null)
    expect(prompt).toContain('Custom Coder Instructions Here')
  })

  it('should use custom VALIDATOR.md template if present', async () => {
    const promptsDir = join(tmpDir, '.dualforge', 'prompts')
    await mkdir(promptsDir, { recursive: true })
    await writeFile(join(promptsDir, 'VALIDATOR.md'), 'Custom Validator Instructions Here', 'utf-8')

    const prompt = await promptBuilder.buildValidatorPrompt(mockModule, 1, null)
    expect(prompt).toContain('Custom Validator Instructions Here')
  })
})

describe('Mock Agent', () => {
  it('should implement the Agent interface correctly', async () => {
    const mockAgent: Agent = {
      name: 'mock-claude',
      execute: async (_prompt: string): Promise<AgentResult> => ({
        success: true,
        output: 'Files created successfully',
        exitCode: 0,
        duration: 1000,
      }),
      isAvailable: async () => true,
    }

    expect(mockAgent.name).toBe('mock-claude')
    expect(await mockAgent.isAvailable()).toBe(true)

    const result = await mockAgent.execute('test prompt', '/tmp')
    expect(result.success).toBe(true)
    expect(result.output).toBe('Files created successfully')
    expect(result.exitCode).toBe(0)
    expect(result.duration).toBe(1000)
  })

  it('should simulate unavailable agent', async () => {
    const unavailableAgent: Agent = {
      name: 'mock-missing',
      execute: async () => ({
        success: false,
        output: 'Agent not found',
        exitCode: 127,
        duration: 0,
      }),
      isAvailable: async () => false,
    }

    expect(await unavailableAgent.isAvailable()).toBe(false)
  })

  it('should simulate agent crash', async () => {
    const crashingAgent: Agent = {
      name: 'mock-crash',
      execute: async (): Promise<AgentResult> => ({
        success: false,
        output: 'Agent crashed: Segmentation fault',
        exitCode: 1,
        duration: 500,
      }),
      isAvailable: async () => true,
    }

    const result = await crashingAgent.execute('test', '/tmp')
    expect(result.success).toBe(false)
    expect(result.output).toContain('crashed')
  })

  it('should simulate agent timeout', async () => {
    const timeoutAgent: Agent = {
      name: 'mock-timeout',
      execute: async (): Promise<AgentResult> => ({
        success: false,
        output: 'Agent timed out after 30 minutes',
        exitCode: 1,
        duration: 30 * 60 * 1000,
      }),
      isAvailable: async () => true,
    }

    const result = await timeoutAgent.execute('test', '/tmp')
    expect(result.success).toBe(false)
    expect(result.output).toContain('timed out')
  })
})
