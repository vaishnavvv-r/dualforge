import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { StateManager } from './state-manager.js'
import { FeedbackManager } from './feedback-manager.js'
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

describe('StateManager', () => {
  let tmpDir: string
  let stateManager: StateManager

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'dualforge-test-'))
    stateManager = new StateManager(tmpDir)
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true })
  })

  it('should initialize state from spec', async () => {
    const state = await stateManager.initialize(mockSpec)

    expect(state.project).toBe('TestApp')
    expect(state.current_module).toBeNull()
    expect(state.current_round).toBe(0)
    expect(Object.keys(state.modules)).toHaveLength(2)
    expect(state.modules.core.status).toBe('pending')
    expect(state.modules.core.rounds).toBe(0)
    expect(state.modules.core.scores).toEqual([])
    expect(state.modules.core.approved_at).toBeNull()
    expect(state.modules.api.status).toBe('pending')
  })

  it('should persist and load state', async () => {
    await stateManager.initialize(mockSpec)
    const loaded = await stateManager.load()

    expect(loaded.project).toBe('TestApp')
    expect(loaded.modules.core.status).toBe('pending')
  })

  it('should update module status', async () => {
    await stateManager.initialize(mockSpec)
    const updated = await stateManager.updateModule('core', {
      status: 'in_progress',
      rounds: 1,
    })

    expect(updated.modules.core.status).toBe('in_progress')
    expect(updated.modules.core.rounds).toBe(1)

    const loaded = await stateManager.load()
    expect(loaded.modules.core.status).toBe('in_progress')
  })

  it('should set approved_at when status is approved', async () => {
    await stateManager.initialize(mockSpec)
    const updated = await stateManager.updateModule('core', {
      status: 'approved',
    })

    expect(updated.modules.core.approved_at).not.toBeNull()
  })

  it('should update scores', async () => {
    await stateManager.initialize(mockSpec)
    await stateManager.updateModule('core', {
      scores: [6],
      rounds: 1,
    })
    const updated = await stateManager.updateModule('core', {
      scores: [6, 8],
      rounds: 2,
    })

    expect(updated.modules.core.scores).toEqual([6, 8])
  })

  it('should set current module and round', async () => {
    await stateManager.initialize(mockSpec)
    const updated = await stateManager.setCurrentModule('core', 1)

    expect(updated.current_module).toBe('core')
    expect(updated.current_round).toBe(1)
  })

  it('should throw when updating non-existent module', async () => {
    await stateManager.initialize(mockSpec)
    await expect(stateManager.updateModule('nonexistent', { status: 'in_progress' }))
      .rejects.toThrow('Module "nonexistent" not found')
  })

  it('should check if state exists', async () => {
    expect(await stateManager.exists()).toBe(false)
    await stateManager.initialize(mockSpec)
    expect(await stateManager.exists()).toBe(true)
  })
})

describe('FeedbackManager', () => {
  let tmpDir: string
  let feedbackManager: FeedbackManager

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'dualforge-test-'))
    feedbackManager = new FeedbackManager(tmpDir)
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true })
  })

  const sampleFeedback = `# Validation Report: core — Round 1
## Score: 7/10
## Status: NEEDS_REVISION
## Issues Found
### Critical (must fix)
- Missing error handling in CreateTask
### Improvements (should fix)
- Add input validation
## What Was Done Well
- Clean entity definitions
## Instructions For Next Round
- Fix the critical issues above`

  const approvedFeedback = `# Validation Report: core — Round 2
## Score: 9/10
## Status: APPROVED
## Issues Found
### Critical (must fix)
- None
### Improvements (should fix)
- Minor naming improvements
## What Was Done Well
- Excellent error handling
- Comprehensive tests`

  it('should write and read feedback', async () => {
    await feedbackManager.writeFeedback('core', 1, sampleFeedback)
    const content = await feedbackManager.readFeedback('core', 1)

    expect(content).toBe(sampleFeedback)
  })

  it('should return null for non-existent feedback', async () => {
    const content = await feedbackManager.readFeedback('core', 99)
    expect(content).toBeNull()
  })

  it('should parse score from feedback', () => {
    const score = feedbackManager.extractScore(sampleFeedback)
    expect(score).toBe(7)
  })

  it('should parse NEEDS_REVISION status', () => {
    const status = feedbackManager.extractStatus(sampleFeedback)
    expect(status).toBe('NEEDS_REVISION')
  })

  it('should parse APPROVED status', () => {
    const status = feedbackManager.extractStatus(approvedFeedback)
    expect(status).toBe('APPROVED')
  })

  it('should get latest feedback', async () => {
    await feedbackManager.writeFeedback('core', 1, sampleFeedback)
    await feedbackManager.writeFeedback('core', 2, approvedFeedback)

    const latest = await feedbackManager.getLatestFeedback('core')
    expect(latest).not.toBeNull()
    expect(latest!.round).toBe(2)
    expect(latest!.score).toBe(9)
    expect(latest!.status).toBe('APPROVED')
  })

  it('should get all feedback for a module', async () => {
    await feedbackManager.writeFeedback('core', 1, sampleFeedback)
    await feedbackManager.writeFeedback('core', 2, approvedFeedback)

    const all = await feedbackManager.getAllFeedback('core')
    expect(all).toHaveLength(2)
    expect(all[0].round).toBe(1)
    expect(all[0].score).toBe(7)
    expect(all[1].round).toBe(2)
    expect(all[1].score).toBe(9)
  })

  it('should return empty array for module with no feedback', async () => {
    const all = await feedbackManager.getAllFeedback('nonexistent')
    expect(all).toEqual([])
  })

  it('should return 0 score for malformed feedback', () => {
    const score = feedbackManager.extractScore('No score here')
    expect(score).toBe(0)
  })

  it('should parse feedback into FeedbackReport', () => {
    const report = feedbackManager.parseFeedback('core', 1, sampleFeedback)
    expect(report.moduleId).toBe('core')
    expect(report.round).toBe(1)
    expect(report.score).toBe(7)
    expect(report.status).toBe('NEEDS_REVISION')
    expect(report.content).toBe(sampleFeedback)
  })
})
