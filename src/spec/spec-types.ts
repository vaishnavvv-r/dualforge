export interface DualForgeSpec {
  project: ProjectConfig
  stack: StackConfig
  architecture: ArchitectureConfig
  modules: ModuleConfig[]
  validation_rules: ValidationRules
}

export interface ProjectConfig {
  name: string
  description: string
  version: string
}

export interface StackConfig {
  language: string
  runtime: string
  framework?: string
  testing?: string
  [key: string]: string | undefined
}

export interface ArchitectureConfig {
  pattern: string
  description?: string
  layers?: string[]
  [key: string]: unknown
}

export interface ModuleConfig {
  id: string
  name: string
  path: string
  depends_on: string[]
  description: string
  deliverables: string[]
  test_requirements: string[]
}

export interface ValidationRules {
  max_iterations: number
  approval_threshold: number
  required_checks: string[]
  test_command?: string
  typecheck_command?: string
  lint_command?: string
  security_command?: string
  execution_timeout?: number
  allowed_commands?: string[]
}

export type ModuleStatus = 'pending' | 'in_progress' | 'approved' | 'failed' | 'escalated'
