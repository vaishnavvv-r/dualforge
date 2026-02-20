import { FeedbackManager } from '../state/feedback-manager.js'
import { logger } from '../utils/logger.js'

export async function report(moduleId: string): Promise<void> {
  const cwd = process.cwd()
  const feedbackManager = new FeedbackManager(cwd)

  const reports = await feedbackManager.getAllFeedback(moduleId)

  if (reports.length === 0) {
    logger.warn(`No feedback found for module "${moduleId}".`)
    logger.info('Make sure you have run the pipeline first: dualforge run')
    return
  }

  logger.info(`═══ Feedback for module: ${moduleId} ═══`)
  logger.info('')

  for (const feedback of reports) {
    logger.info(`--- Round ${feedback.round} (Score: ${feedback.score}/10, Status: ${feedback.status}) ---`)
    console.log(feedback.content)
    console.log('')
  }
}
