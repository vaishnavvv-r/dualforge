import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import type { DualForgeSpec, ModuleStatus } from '../spec/spec-types.js'

export interface ModuleState {
  status: ModuleStatus
  rounds: number
  scores: number[]
  approved_at: string | null
}

export interface PipelineState {
  project: string
  started_at: string
  current_module: string | null
  current_round: number
  modules: Record<string, ModuleState>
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
      }
    }

    const state: PipelineState = {
      project: spec.project.name,
      started_at: new Date().toISOString(),
      current_module: null,
      current_round: 0,
      modules,
    }

    await this.save(state)
    return state
  }

  async load(): Promise<PipelineState> {
    const content = await readFile(this.statePath, 'utf-8')
    return JSON.parse(content) as PipelineState
  }

  async save(state: PipelineState): Promise<void> {
    const dir = dirname(this.statePath)
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true })
    }
    await writeFile(this.statePath, JSON.stringify(state, null, 2), 'utf-8')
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
}
