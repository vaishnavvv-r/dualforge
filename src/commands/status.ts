import { join } from 'node:path'
import { StateManager } from '../state/state-manager.js'
import { logger } from '../utils/logger.js'

export async function status(): Promise<void> {
  const cwd = process.cwd()
  const stateManager = new StateManager(cwd)

  if (!await stateManager.exists()) {
    logger.error('No pipeline state found. Run "dualforge run" first.')
    process.exit(1)
  }

  const state = await stateManager.load()

  logger.info(`Project: ${state.project}`)
  logger.info(`Started: ${state.started_at}`)
  if (state.current_module) {
    logger.info(`Current: ${state.current_module} (round ${state.current_round})`)
  }
  logger.info('')

  const headers = ['Module', 'Status', 'Rounds', 'Scores', 'Approved At']
  const rows = Object.entries(state.modules).map(([id, mod]) => [
    id,
    mod.status.toUpperCase(),
    String(mod.rounds),
    mod.scores.length > 0 ? mod.scores.map((s) => `${s}/10`).join(', ') : '-',
    mod.approved_at ? new Date(mod.approved_at).toLocaleString() : '-',
  ])

  logger.table(headers, rows)
}
