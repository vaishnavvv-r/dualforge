import { execa } from 'execa'

export interface CliStatus {
  claude: boolean
  gemini: boolean
}

export async function detectClis(): Promise<CliStatus> {
  const [claude, gemini] = await Promise.all([
    checkCli('claude'),
    checkCli('gemini'),
  ])
  return { claude, gemini }
}

async function checkCli(command: string): Promise<boolean> {
  try {
    await execa(command, ['--version'])
    return true
  } catch {
    return false
  }
}

export function formatMissingClis(status: CliStatus): string[] {
  const errors: string[] = []
  if (!status.claude) {
    errors.push(
      'Claude Code CLI not found. Install: npm install -g @anthropic-ai/claude-code'
    )
  }
  if (!status.gemini) {
    errors.push(
      'Gemini CLI not found. Install: npm install -g @google/gemini-cli'
    )
  }
  return errors
}
