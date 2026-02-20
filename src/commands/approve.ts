import { StateManager } from '../state/state-manager.js'
import { logger } from '../utils/logger.js'

export async function approve(moduleId: string): Promise<void> {
  const cwd = process.cwd()
  const stateManager = new StateManager(cwd)

  if (!await stateManager.exists()) {
    logger.error('No pipeline state found. Run "dualforge run" first.')
    process.exit(1)
  }

  try {
    const modState = await stateManager.getModuleState(moduleId)

    if (modState.status === 'approved') {
      logger.info(`Module "${moduleId}" is already approved.`)
      return
    }

    await stateManager.updateModule(moduleId, { status: 'approved' })
    logger.success(`Module "${moduleId}" manually approved.`)
  } catch (error) {
    logger.error((error as Error).message)
    process.exit(1)
  }
}
