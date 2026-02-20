import { readFile } from 'node:fs/promises'
import { parse as parseYaml } from 'yaml'
import type { DualForgeSpec, ModuleConfig, ValidationRules } from './spec-types.js'

export class SpecParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SpecParseError'
  }
}

export async function parseSpecFile(filePath: string): Promise<DualForgeSpec> {
  const content = await readFile(filePath, 'utf-8')
  return parseSpec(content)
}

export function parseSpec(yamlContent: string): DualForgeSpec {
  const raw = parseYaml(yamlContent)

  if (!raw || typeof raw !== 'object') {
    throw new SpecParseError('Spec file is empty or not a valid YAML object')
  }

  validateProject(raw)
  validateStack(raw)
  validateArchitecture(raw)
  const modules = validateModules(raw)
  validateModuleDependencies(modules)
  detectCircularDependencies(modules)
  const validationRules = validateValidationRules(raw)

  return {
    project: raw.project,
    stack: raw.stack,
    architecture: raw.architecture,
    modules,
    validation_rules: validationRules,
  }
}

function validateProject(raw: Record<string, unknown>): void {
  if (!raw.project || typeof raw.project !== 'object') {
    throw new SpecParseError('Missing required field: project')
  }
  const project = raw.project as Record<string, unknown>
  for (const field of ['name', 'description', 'version']) {
    if (!project[field] || typeof project[field] !== 'string') {
      throw new SpecParseError(`Missing required field: project.${field}`)
    }
  }
}

function validateStack(raw: Record<string, unknown>): void {
  if (!raw.stack || typeof raw.stack !== 'object') {
    throw new SpecParseError('Missing required field: stack')
  }
  const stack = raw.stack as Record<string, unknown>
  for (const field of ['language', 'runtime']) {
    if (!stack[field] || typeof stack[field] !== 'string') {
      throw new SpecParseError(`Missing required field: stack.${field}`)
    }
  }
}

function validateArchitecture(raw: Record<string, unknown>): void {
  if (!raw.architecture || typeof raw.architecture !== 'object') {
    throw new SpecParseError('Missing required field: architecture')
  }
  const arch = raw.architecture as Record<string, unknown>
  if (!arch.pattern || typeof arch.pattern !== 'string') {
    throw new SpecParseError('Missing required field: architecture.pattern')
  }
}

function validateModules(raw: Record<string, unknown>): ModuleConfig[] {
  if (!raw.modules || !Array.isArray(raw.modules)) {
    throw new SpecParseError('Missing required field: modules (must be an array)')
  }

  if (raw.modules.length === 0) {
    throw new SpecParseError('modules array must not be empty')
  }

  const ids = new Set<string>()

  return raw.modules.map((mod: unknown, index: number) => {
    if (!mod || typeof mod !== 'object') {
      throw new SpecParseError(`modules[${index}] is not a valid object`)
    }

    const m = mod as Record<string, unknown>
    const requiredStrings = ['id', 'name', 'path', 'description']
    for (const field of requiredStrings) {
      if (!m[field] || typeof m[field] !== 'string') {
        throw new SpecParseError(`Missing required field: modules[${index}].${field}`)
      }
    }

    const id = m.id as string
    if (ids.has(id)) {
      throw new SpecParseError(`Duplicate module id: "${id}"`)
    }
    ids.add(id)

    const requiredArrays = ['depends_on', 'deliverables', 'test_requirements']
    for (const field of requiredArrays) {
      if (!Array.isArray(m[field])) {
        throw new SpecParseError(`Missing required field: modules[${index}].${field} (must be an array)`)
      }
    }

    return {
      id,
      name: m.name as string,
      path: m.path as string,
      depends_on: m.depends_on as string[],
      description: m.description as string,
      deliverables: m.deliverables as string[],
      test_requirements: m.test_requirements as string[],
    }
  })
}

function validateModuleDependencies(modules: ModuleConfig[]): void {
  const ids = new Set(modules.map((m) => m.id))
  for (const mod of modules) {
    for (const dep of mod.depends_on) {
      if (!ids.has(dep)) {
        throw new SpecParseError(
          `Module "${mod.id}" depends on "${dep}", which does not exist`
        )
      }
    }
  }
}

function detectCircularDependencies(modules: ModuleConfig[]): void {
  const graph = new Map<string, string[]>()
  for (const mod of modules) {
    graph.set(mod.id, mod.depends_on)
  }

  const visited = new Set<string>()
  const inStack = new Set<string>()
  const path: string[] = []

  function dfs(nodeId: string): void {
    if (inStack.has(nodeId)) {
      const cycleStart = path.indexOf(nodeId)
      const cycle = path.slice(cycleStart).concat(nodeId)
      throw new SpecParseError(
        `Circular dependency detected: ${cycle.join(' → ')}`
      )
    }

    if (visited.has(nodeId)) return

    visited.add(nodeId)
    inStack.add(nodeId)
    path.push(nodeId)

    const deps = graph.get(nodeId) || []
    for (const dep of deps) {
      dfs(dep)
    }

    path.pop()
    inStack.delete(nodeId)
  }

  for (const mod of modules) {
    dfs(mod.id)
  }
}

function validateValidationRules(raw: Record<string, unknown>): ValidationRules {
  const defaults: ValidationRules = {
    max_iterations: 5,
    approval_threshold: 8,
    required_checks: ['tests_pass', 'no_critical_issues'],
  }

  if (!raw.validation_rules || typeof raw.validation_rules !== 'object') {
    return defaults
  }

  const rules = raw.validation_rules as Record<string, unknown>

  return {
    max_iterations:
      typeof rules.max_iterations === 'number' ? rules.max_iterations : defaults.max_iterations,
    approval_threshold:
      typeof rules.approval_threshold === 'number'
        ? rules.approval_threshold
        : defaults.approval_threshold,
    required_checks: Array.isArray(rules.required_checks)
      ? (rules.required_checks as string[])
      : defaults.required_checks,
  }
}
