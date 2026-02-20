import { describe, it, expect } from 'vitest'
import { formatMissingClis } from './cli-detector.js'

describe('formatMissingClis', () => {
  it('should return empty array when both CLIs are available', () => {
    const errors = formatMissingClis({ claude: true, gemini: true })
    expect(errors).toEqual([])
  })

  it('should return error for missing claude', () => {
    const errors = formatMissingClis({ claude: false, gemini: true })
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('Claude Code CLI not found')
    expect(errors[0]).toContain('@anthropic-ai/claude-code')
  })

  it('should return error for missing gemini', () => {
    const errors = formatMissingClis({ claude: true, gemini: false })
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('Gemini CLI not found')
    expect(errors[0]).toContain('@google/gemini-cli')
  })

  it('should return both errors when both are missing', () => {
    const errors = formatMissingClis({ claude: false, gemini: false })
    expect(errors).toHaveLength(2)
  })
})
