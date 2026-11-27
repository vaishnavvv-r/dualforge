import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve } from 'node:path'

export class WorkspaceSecurityError extends Error { constructor(message: string) { super(message); this.name = 'WorkspaceSecurityError' } }

export function safeWorkspacePath(workspace: string, requested: string): string {
  if (isAbsolute(requested)) throw new WorkspaceSecurityError('Absolute paths are not permitted')
  const root = resolve(workspace)
  const target = resolve(root, requested)
  const rel = relative(root, target)
  if (rel.startsWith('..') || isAbsolute(rel)) throw new WorkspaceSecurityError('Path escapes assigned workspace')
  if (rel === '.dualforge' || rel.startsWith('.dualforge\\') || rel.startsWith('.dualforge/')) throw new WorkspaceSecurityError('DualForge control files are protected')
  return target
}

export class SafeWorkspace {
  constructor(readonly root: string) {}
  async read(requested: string): Promise<string> { return readFile(safeWorkspacePath(this.root, requested), 'utf8') }
  async write(requested: string, content: string): Promise<void> {
    const target = safeWorkspacePath(this.root, requested)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, content, 'utf8')
  }
}
