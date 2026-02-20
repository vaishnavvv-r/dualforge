import type { ModuleConfig } from '../spec/spec-types.js'

export class ModuleQueueError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ModuleQueueError'
  }
}

export function topologicalSort(modules: ModuleConfig[]): ModuleConfig[] {
  const moduleMap = new Map<string, ModuleConfig>()
  const inDegree = new Map<string, number>()
  const adjacency = new Map<string, string[]>()

  for (const mod of modules) {
    moduleMap.set(mod.id, mod)
    inDegree.set(mod.id, 0)
    adjacency.set(mod.id, [])
  }

  for (const mod of modules) {
    for (const dep of mod.depends_on) {
      if (!moduleMap.has(dep)) {
        throw new ModuleQueueError(
          `Module "${mod.id}" depends on "${dep}", which does not exist`
        )
      }
      adjacency.get(dep)!.push(mod.id)
      inDegree.set(mod.id, (inDegree.get(mod.id) || 0) + 1)
    }
  }

  const queue: string[] = []
  for (const [id, degree] of inDegree) {
    if (degree === 0) {
      queue.push(id)
    }
  }

  const sorted: ModuleConfig[] = []

  while (queue.length > 0) {
    queue.sort()
    const current = queue.shift()!
    sorted.push(moduleMap.get(current)!)

    for (const neighbor of adjacency.get(current)!) {
      const newDegree = (inDegree.get(neighbor) || 0) - 1
      inDegree.set(neighbor, newDegree)
      if (newDegree === 0) {
        queue.push(neighbor)
      }
    }
  }

  if (sorted.length !== modules.length) {
    const remaining = modules
      .filter((m) => !sorted.find((s) => s.id === m.id))
      .map((m) => m.id)
    throw new ModuleQueueError(
      `Circular dependency detected among modules: ${remaining.join(', ')}`
    )
  }

  return sorted
}
