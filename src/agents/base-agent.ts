export interface AgentResult {
  success: boolean
  output: string
  exitCode: number
  duration: number
}

export interface Agent {
  name: string
  execute(prompt: string, workingDir: string): Promise<AgentResult>
  isAvailable(): Promise<boolean>
}
