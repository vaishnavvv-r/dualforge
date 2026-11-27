import { execa } from 'execa'

export interface CliStatus {
  gemini: boolean
  huggingface?: boolean
  groq?: boolean
  openrouter?: boolean
  coder?: 'huggingface' | 'groq' | 'openrouter'
  /** Legacy input compatibility for v1.0 callers. */
  claude?: boolean
}

export async function detectClis(): Promise<CliStatus> {
  const gemini = await checkCli('gemini')
  const coder = process.env.CODER_PROVIDER === 'groq' ? 'groq' : process.env.CODER_PROVIDER === 'openrouter' ? 'openrouter' : 'huggingface'
  return { gemini, coder, huggingface: Boolean(process.env.HF_TOKEN && process.env.HF_MODEL), groq: Boolean(process.env.GROQ_API_KEY && process.env.GROQ_MODEL), openrouter: Boolean(process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_MODEL) }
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
  if (status.huggingface === undefined && status.claude !== undefined) {
    if (!status.claude) errors.push('Legacy coder CLI unavailable; configure OPENAI_API_KEY for v1.1.')
    if (!status.gemini) errors.push('Gemini CLI not found. Install: npm install -g @google/gemini-cli')
    return errors
  }
  if (status.coder === 'groq') {
    if (!status.groq) errors.push('GROQ_API_KEY and GROQ_MODEL are required. Configure them in the environment.')
  } else if (status.coder === 'openrouter') {
    if (!status.openrouter) errors.push('OPENROUTER_API_KEY and OPENROUTER_MODEL are required. Configure them in the environment.')
  } else if (!status.huggingface) {
    errors.push('HF_TOKEN and HF_MODEL are required. Configure them in the environment.')
  }
  if (!status.gemini) {
    errors.push(
      'Gemini CLI not found. Install: npm install -g @google/gemini-cli'
    )
  }
  return errors
}
