export interface AgentResult {
  success: boolean
  output: string
  exitCode: number
  duration: number
  tokenUsage?: { input: number; output: number; total: number }
  filesChanged?: string[]
  errorCode?: string
  validationReport?: ValidationReport
}

export interface ValidationReport {
  score: number
  approved: boolean
  issues: string[]
  missingRequirements: string[]
  securityIssues: string[]
  suggestions: string[]
  reason: string
}

export interface Agent {
  name: string
  execute(prompt: string, workingDir: string): Promise<AgentResult>
  isAvailable(): Promise<boolean>
}
