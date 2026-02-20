import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { topologicalSort, ModuleQueueError } from './module-queue.js'
import { Orchestrator } from './orchestrator.js'
import type { Agent, AgentResult } from '../agents/base-agent.js'
import type { ModuleConfig, DualForgeSpec } from '../spec/spec-types.js'

describe('topologicalSort', () => {
  it('should sort modules with no dependencies', () => {
    const modules: ModuleConfig[] = [
      { id: 'b', name: 'B', path: 'b/', depends_on: [], description: 'B', deliverables: [], test_requirements: [] },
      { id: 'a', name: 'A', path: 'a/', depends_on: [], description: 'A', deliverables: [], test_requirements: [] },
    ]
    const sorted = topologicalSort(modules)
    expect(sorted.map((m) => m.id)).toEqual(['a', 'b'])
  })

  it('should sort A before B when B depends on A', () => {
    const modules: ModuleConfig[] = [
      { id: 'b', name: 'B', path: 'b/', depends_on: ['a'], description: 'B', deliverables: [], test_requirements: [] },
      { id: 'a', name: 'A', path: 'a/', depends_on: [], description: 'A', deliverables: [], test_requirements: [] },
    ]
    const sorted = topologicalSort(modules)
    const ids = sorted.map((m) => m.id)
    expect(ids.indexOf('a')).toBeLessThan(ids.indexOf('b'))
  })

  it('should handle a chain: A → B → C', () => {
    const modules: ModuleConfig[] = [
      { id: 'c', name: 'C', path: 'c/', depends_on: ['b'], description: 'C', deliverables: [], test_requirements: [] },
      { id: 'a', name: 'A', path: 'a/', depends_on: [], description: 'A', deliverables: [], test_requirements: [] },
      { id: 'b', name: 'B', path: 'b/', depends_on: ['a'], description: 'B', deliverables: [], test_requirements: [] },
    ]
    const sorted = topologicalSort(modules)
    const ids = sorted.map((m) => m.id)
    expect(ids).toEqual(['a', 'b', 'c'])
  })

  it('should detect circular dependency', () => {
    const modules: ModuleConfig[] = [
      { id: 'a', name: 'A', path: 'a/', depends_on: ['b'], description: 'A', deliverables: [], test_requirements: [] },
      { id: 'b', name: 'B', path: 'b/', depends_on: ['a'], description: 'B', deliverables: [], test_requirements: [] },
    ]
    expect(() => topologicalSort(modules)).toThrow(ModuleQueueError)
    expect(() => topologicalSort(modules)).toThrow('Circular dependency')
  })

  it('should detect 3-way circular dependency', () => {
    const modules: ModuleConfig[] = [
      { id: 'a', name: 'A', path: 'a/', depends_on: ['c'], description: 'A', deliverables: [], test_requirements: [] },
      { id: 'b', name: 'B', path: 'b/', depends_on: ['a'], description: 'B', deliverables: [], test_requirements: [] },
      { id: 'c', name: 'C', path: 'c/', depends_on: ['b'], description: 'C', deliverables: [], test_requirements: [] },
    ]
    expect(() => topologicalSort(modules)).toThrow('Circular dependency')
  })

  it('should throw on non-existent dependency', () => {
    const modules: ModuleConfig[] = [
      { id: 'a', name: 'A', path: 'a/', depends_on: ['ghost'], description: 'A', deliverables: [], test_requirements: [] },
    ]
    expect(() => topologicalSort(modules)).toThrow('does not exist')
  })
})

describe('Orchestrator', () => {
  let tmpDir: string
  let roundCounter: number

  const createMockSpec = (maxIterations = 5): DualForgeSpec => ({
    project: { name: 'TestApp', description: 'Test', version: '1.0.0' },
    stack: { language: 'TypeScript', runtime: 'Node.js' },
    architecture: { pattern: 'clean' },
    modules: [
      {
        id: 'core',
        name: 'Core',
        path: 'src/core/',
        depends_on: [],
        description: 'Core module',
        deliverables: ['entities'],
        test_requirements: ['unit tests'],
      },
    ],
    validation_rules: {
      max_iterations: maxIterations,
      approval_threshold: 8,
      required_checks: ['tests_pass'],
    },
  })

  const createMockAgent = (resultFn?: (prompt: string) => AgentResult): Agent => ({
    name: 'mock-agent',
    execute: async (prompt: string) => resultFn
      ? resultFn(prompt)
      : { success: true, output: 'Done', exitCode: 0, duration: 100 },
    isAvailable: async () => true,
  })

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'dualforge-orch-'))
    roundCounter = 0
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true })
  })

  it('should stop after max_iterations', async () => {
    const spec = createMockSpec(2)
    const logs: string[] = []

    // Validator never writes a feedback file with APPROVED
    const validatorAgent = createMockAgent(async () => {
      roundCounter++
      const feedbackDir = join(tmpDir, '.dualforge', 'feedback')
      await mkdir(feedbackDir, { recursive: true })
      await writeFile(
        join(feedbackDir, `core-r${roundCounter}.md`),
        `# Validation Report: core — Round ${roundCounter}\n## Score: 5/10\n## Status: NEEDS_REVISION\n## Issues Found\n- Needs work`,
        'utf-8'
      )
      return { success: true, output: 'Review done', exitCode: 0, duration: 100 }
    })

    const orchestrator = new Orchestrator({
      projectDir: tmpDir,
      spec,
      coderAgent: createMockAgent(),
      validatorAgent,
      onLog: (level, msg) => logs.push(`[${level}] ${msg}`),
    })

    const results = await orchestrator.run()

    expect(results[0].approved).toBe(false)
    expect(results[0].escalated).toBe(true)
    expect(logs.some((l) => l.includes('not approved after'))).toBe(true)
  })

  it('should approve module when score >= threshold', async () => {
    const spec = createMockSpec(5)

    const validatorAgent = createMockAgent(async () => {
      roundCounter++
      const feedbackDir = join(tmpDir, '.dualforge', 'feedback')
      await mkdir(feedbackDir, { recursive: true })
      await writeFile(
        join(feedbackDir, `core-r${roundCounter}.md`),
        `# Validation Report: core — Round ${roundCounter}\n## Score: 9/10\n## Status: APPROVED\n## Issues Found\n- None`,
        'utf-8'
      )
      return { success: true, output: 'Approved!', exitCode: 0, duration: 100 }
    })

    const logs: string[] = []
    const orchestrator = new Orchestrator({
      projectDir: tmpDir,
      spec,
      coderAgent: createMockAgent(),
      validatorAgent,
      onLog: (level, msg) => logs.push(`[${level}] ${msg}`),
    })

    const results = await orchestrator.run()

    expect(results[0].approved).toBe(true)
    expect(results[0].rounds).toBe(1)
    expect(results[0].finalScore).toBe(9)
    expect(logs.some((l) => l.includes('approved in round 1'))).toBe(true)
  })

  it('should skip already-approved modules on resume', async () => {
    const spec = createMockSpec(5)
    const logs: string[] = []

    // First, initialize state and set core as approved
    const { StateManager } = await import('../state/state-manager.js')
    const stateManager = new StateManager(tmpDir)
    await stateManager.initialize(spec)
    await stateManager.updateModule('core', { status: 'approved', rounds: 1, scores: [9] })

    const orchestrator = new Orchestrator({
      projectDir: tmpDir,
      spec,
      coderAgent: createMockAgent(),
      validatorAgent: createMockAgent(),
      onLog: (level, msg) => logs.push(`[${level}] ${msg}`),
    })

    const results = await orchestrator.run(true) // skipApproved = true

    expect(results[0].approved).toBe(true)
    expect(logs.some((l) => l.includes('Skipping already-approved'))).toBe(true)
  })

  it('should handle multi-module pipeline', async () => {
    const spec: DualForgeSpec = {
      project: { name: 'TestApp', description: 'Test', version: '1.0.0' },
      stack: { language: 'TypeScript', runtime: 'Node.js' },
      architecture: { pattern: 'clean' },
      modules: [
        { id: 'core', name: 'Core', path: 'src/core/', depends_on: [], description: 'Core', deliverables: ['e'], test_requirements: ['t'] },
        { id: 'api', name: 'API', path: 'src/api/', depends_on: ['core'], description: 'API', deliverables: ['r'], test_requirements: ['t'] },
      ],
      validation_rules: { max_iterations: 3, approval_threshold: 8, required_checks: ['tests_pass'] },
    }

    let moduleRound = { core: 0, api: 0 }
    const validatorAgent: Agent = {
      name: 'mock-validator',
      execute: async (prompt: string) => {
        const modId = prompt.includes('## Module: api') ? 'api' : 'core'
        moduleRound[modId]++
        const feedbackDir = join(tmpDir, '.dualforge', 'feedback')
        await mkdir(feedbackDir, { recursive: true })
        await writeFile(
          join(feedbackDir, `${modId}-r${moduleRound[modId]}.md`),
          `# Validation Report: ${modId} — Round ${moduleRound[modId]}\n## Score: 9/10\n## Status: APPROVED\n## Issues Found\n- None`,
          'utf-8'
        )
        return { success: true, output: 'Done', exitCode: 0, duration: 100 }
      },
      isAvailable: async () => true,
    }

    const orchestrator = new Orchestrator({
      projectDir: tmpDir,
      spec,
      coderAgent: createMockAgent(),
      validatorAgent,
    })

    const results = await orchestrator.run()

    expect(results).toHaveLength(2)
    expect(results[0].moduleId).toBe('core')
    expect(results[0].approved).toBe(true)
    expect(results[1].moduleId).toBe('api')
    expect(results[1].approved).toBe(true)
  })
})
