import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtemp, rm, readdir, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { StateManager } from '../state/state-manager.js'
import { FeedbackManager } from '../state/feedback-manager.js'
import type { DualForgeSpec } from '../spec/spec-types.js'

const mockSpec: DualForgeSpec = {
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
    {
      id: 'api',
      name: 'API',
      path: 'src/api/',
      depends_on: ['core'],
      description: 'API module',
      deliverables: ['routes'],
      test_requirements: ['integration tests'],
    },
  ],
  validation_rules: {
    max_iterations: 5,
    approval_threshold: 8,
    required_checks: ['tests_pass'],
  },
}

describe('init command', () => {
  let tmpDir: string
  let originalCwd: string

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'dualforge-init-'))
    originalCwd = process.cwd()
    process.chdir(tmpDir)
  })

  afterEach(async () => {
    process.chdir(originalCwd)
    await rm(tmpDir, { recursive: true, force: true })
  })

  it('should create all expected directories and files', async () => {
    // Dynamically import to get fresh module
    const { init } = await import('./init.js')
    await init()

    const dualforgeDir = join(tmpDir, '.dualforge')
    expect(existsSync(dualforgeDir)).toBe(true)
    expect(existsSync(join(dualforgeDir, 'feedback'))).toBe(true)
    expect(existsSync(join(dualforgeDir, 'logs'))).toBe(true)
    expect(existsSync(join(dualforgeDir, 'prompts'))).toBe(true)
    expect(existsSync(join(dualforgeDir, 'spec.yaml'))).toBe(true)
    expect(existsSync(join(dualforgeDir, 'config.yaml'))).toBe(true)
    expect(existsSync(join(dualforgeDir, 'prompts', 'CODER.md'))).toBe(true)
    expect(existsSync(join(dualforgeDir, 'prompts', 'VALIDATOR.md'))).toBe(true)
  })

  it('should create valid spec.yaml template', async () => {
    const { init } = await import('./init.js')
    await init()

    const specContent = await readFile(join(tmpDir, '.dualforge', 'spec.yaml'), 'utf-8')
    expect(specContent).toContain('project:')
    expect(specContent).toContain('modules:')
    expect(specContent).toContain('validation_rules:')
  })
})

describe('status command', () => {
  let tmpDir: string

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'dualforge-status-'))
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true })
  })

  it('should read and display state correctly', async () => {
    const stateManager = new StateManager(tmpDir)
    await stateManager.initialize(mockSpec)
    await stateManager.updateModule('core', {
      status: 'approved',
      rounds: 2,
      scores: [6, 9],
    })

    const state = await stateManager.load()
    expect(state.modules.core.status).toBe('approved')
    expect(state.modules.core.rounds).toBe(2)
    expect(state.modules.core.scores).toEqual([6, 9])
    expect(state.modules.api.status).toBe('pending')
  })
})

describe('resume command', () => {
  let tmpDir: string

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'dualforge-resume-'))
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true })
  })

  it('should find the correct starting module', async () => {
    const stateManager = new StateManager(tmpDir)
    await stateManager.initialize(mockSpec)
    await stateManager.updateModule('core', { status: 'approved', rounds: 1, scores: [9] })

    const state = await stateManager.load()
    const pendingModules = Object.entries(state.modules)
      .filter(([_, mod]) => mod.status !== 'approved')
      .map(([id]) => id)

    expect(pendingModules).toEqual(['api'])
  })

  it('should find no modules when all approved', async () => {
    const stateManager = new StateManager(tmpDir)
    await stateManager.initialize(mockSpec)
    await stateManager.updateModule('core', { status: 'approved', rounds: 1, scores: [9] })
    await stateManager.updateModule('api', { status: 'approved', rounds: 1, scores: [8] })

    const state = await stateManager.load()
    const pendingModules = Object.entries(state.modules)
      .filter(([_, mod]) => mod.status !== 'approved')
      .map(([id]) => id)

    expect(pendingModules).toEqual([])
  })
})

describe('report command', () => {
  let tmpDir: string

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'dualforge-report-'))
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true })
  })

  it('should retrieve all feedback for a module', async () => {
    const feedbackManager = new FeedbackManager(tmpDir)
    await feedbackManager.writeFeedback('core', 1, '## Score: 6/10\n## Status: NEEDS_REVISION')
    await feedbackManager.writeFeedback('core', 2, '## Score: 9/10\n## Status: APPROVED')

    const reports = await feedbackManager.getAllFeedback('core')
    expect(reports).toHaveLength(2)
    expect(reports[0].score).toBe(6)
    expect(reports[1].score).toBe(9)
  })
})

describe('approve command', () => {
  let tmpDir: string

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'dualforge-approve-'))
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true })
  })

  it('should manually approve a module', async () => {
    const stateManager = new StateManager(tmpDir)
    await stateManager.initialize(mockSpec)

    await stateManager.updateModule('core', { status: 'approved' })
    const state = await stateManager.load()

    expect(state.modules.core.status).toBe('approved')
    expect(state.modules.core.approved_at).not.toBeNull()
  })
})
