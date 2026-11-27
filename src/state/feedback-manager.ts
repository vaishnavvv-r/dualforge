import { readFile, writeFile, mkdir, readdir, rename } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export interface FeedbackReport {
  moduleId: string
  round: number
  score: number
  status: 'APPROVED' | 'NEEDS_REVISION'
  content: string
  generatedAt?: string
  valid?: boolean
}

export class FeedbackManager {
  private feedbackDir: string

  constructor(baseDir: string) {
    this.feedbackDir = join(baseDir, '.dualforge', 'feedback')
  }

  async ensureDir(): Promise<void> {
    if (!existsSync(this.feedbackDir)) {
      await mkdir(this.feedbackDir, { recursive: true })
    }
  }

  getFeedbackPath(moduleId: string, round: number): string {
    return join(this.feedbackDir, `${moduleId}-r${round}.md`)
  }

  async writeFeedback(moduleId: string, round: number, content: string): Promise<string> {
    await this.ensureDir()
    const filePath = this.getFeedbackPath(moduleId, round)
    const temp = `${filePath}.${process.pid}.tmp`
    await writeFile(temp, content, 'utf-8')
    await rename(temp, filePath)
    return filePath
  }

  async readFeedback(moduleId: string, round: number): Promise<string | null> {
    const filePath = this.getFeedbackPath(moduleId, round)
    if (!existsSync(filePath)) {
      return null
    }
    return readFile(filePath, 'utf-8')
  }

  async getLatestFeedback(moduleId: string): Promise<FeedbackReport | null> {
    await this.ensureDir()
    const files = await readdir(this.feedbackDir)
    const moduleFiles = files
      .filter((f) => f.startsWith(`${moduleId}-r`) && f.endsWith('.md'))
      .sort((a, b) => this.extractRound(a) - this.extractRound(b))

    if (moduleFiles.length === 0) return null

    const latestFile = moduleFiles[moduleFiles.length - 1]
    const round = this.extractRound(latestFile)
    const content = await readFile(join(this.feedbackDir, latestFile), 'utf-8')

    return this.parseFeedback(moduleId, round, content)
  }

  async getAllFeedback(moduleId: string): Promise<FeedbackReport[]> {
    await this.ensureDir()
    const files = await readdir(this.feedbackDir)
    const moduleFiles = files
      .filter((f) => f.startsWith(`${moduleId}-r`) && f.endsWith('.md'))
      .sort()

    const reports: FeedbackReport[] = []
    for (const file of moduleFiles) {
      const round = this.extractRound(file)
      const content = await readFile(join(this.feedbackDir, file), 'utf-8')
      reports.push(this.parseFeedback(moduleId, round, content))
    }

    return reports
  }

  parseFeedback(moduleId: string, round: number, content: string): FeedbackReport {
    const score = this.extractScore(content)
    const status = this.extractStatus(content)

    return {
      moduleId,
      round,
      score,
      status,
      content,
      valid: score >= 0 && score <= 10 && /Status:\s*(APPROVED|NEEDS_REVISION)/i.test(content),
    }
  }

  extractScore(content: string): number {
    const scoreMatch = content.match(/##\s*Score:\s*(\d+)\s*\/\s*10/i)
    if (scoreMatch) {
      return parseInt(scoreMatch[1], 10)
    }
    const altMatch = content.match(/Score:\s*(\d+)\s*\/\s*10/i)
    if (altMatch) {
      return parseInt(altMatch[1], 10)
    }
    return 0
  }

  extractStatus(content: string): 'APPROVED' | 'NEEDS_REVISION' {
    if (/Status:\s*APPROVED/i.test(content)) {
      return 'APPROVED'
    }
    return 'NEEDS_REVISION'
  }

  private extractRound(filename: string): number {
    const match = filename.match(/-r(\d+)\.md$/)
    return match ? parseInt(match[1], 10) : 0
  }
}
