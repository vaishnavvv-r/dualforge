import { readFile, writeFile, mkdir, rename, copyFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import type { DualForgeSpec, ModuleStatus } from '../spec/spec-types.js'

export interface ModuleState {
  status: ModuleStatus
  rounds: number
  scores: number[]
  approved_at: string | null
  failure_reason?: string | null
  last_execution?: { coder: string; validator: string; tests: boolean; at: string }
}

export interface PipelineState {
  project: string
  started_at: string
  current_module: string | null
  current_round: number
  modules: Record<string, ModuleState>
  status?: 'running' | 'completed' | 'failed' | 'paused'
  updated_at?: string
}

export class StateManager {
  private statePath: string

  constructor(baseDir: string) {
    this.statePath = join(baseDir, '.dualforge', 'state.json')
  }

  async initialize(spec: DualForgeSpec): Promise<PipelineState> {
    const modules: Record<string, ModuleState> = {}
    for (const mod of spec.modules) {
      modules[mod.id] = {
        status: 'pending',
        rounds: 0,
        scores: [],
        approved_at: null,
        failure_reason: null,
      }
    }

    const state: PipelineState = {
      project: spec.project.name,
      started_at: new Date().toISOString(),
      current_module: null,
      current_round: 0,
      modules,
      status: 'running',
      updated_at: new Date().toISOString(),
    }

    await this.save(state)
    return state
  }

  async load(): Promise<PipelineState> {
    const content = await readFile(this.statePath, 'utf-8')
    const state = JSON.parse(content) as PipelineState
    this.validate(state)
    return state
  }

  async save(state: PipelineState): Promise<void> {
    const dir = dirname(this.statePath)
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true })
    }
    const backup = `${this.statePath}.bak`
    if (existsSync(this.statePath)) await copyFile(this.statePath, backup)
    const temp = `${this.statePath}.${process.pid}.tmp`
    state.updated_at = new Date().toISOString()
    await writeFile(temp, JSON.stringify(state, null, 2), 'utf-8')
    await rename(temp, this.statePath)
  }

  async exists(): Promise<boolean> {
    return existsSync(this.statePath)
  }

  async updateModule(
    moduleId: string,
    updates: Partial<ModuleState>
  ): Promise<PipelineState> {
    const state = await this.load()
    if (!state.modules[moduleId]) {
      throw new Error(`Module "${moduleId}" not found in state`)
    }
    state.modules[moduleId] = { ...state.modules[moduleId], ...updates }
    if (updates.status === 'approved') {
      state.modules[moduleId].approved_at = new Date().toISOString()
    }
    await this.save(state)
    return state
  }

  async setCurrentModule(moduleId: string, round: number): Promise<PipelineState> {
    const state = await this.load()
    state.current_module = moduleId
    state.current_round = round
    await this.save(state)
    return state
  }

  async getModuleState(moduleId: string): Promise<ModuleState> {
    const state = await this.load()
    if (!state.modules[moduleId]) {
      throw new Error(`Module "${moduleId}" not found in state`)
    }
    return state.modules[moduleId]
  }

  private validate(state: PipelineState): void {
    if (!state || typeof state.project !== 'string' || !state.modules || typeof state.modules !== 'object') {
      throw new Error('Invalid DualForge state: expected project and modules')
    }
    for (const [id, mod] of Object.entries(state.modules)) {
      if (!['pending', 'in_progress', 'approved', 'failed', 'escalated'].includes(mod.status) || !Number.isInteger(mod.rounds)) {
        throw new Error(`Invalid state for module "${id}"`)
      }
    }
  }
}
