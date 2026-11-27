import { describe, it, expect } from 'vitest'
import { formatMissingClis } from './cli-detector.js'

describe('formatMissingClis', () => {
  it('should return empty array when both CLIs are available', () => {
    const errors = formatMissingClis({ claude: true, gemini: true })
    expect(errors).toEqual([])
  })

  it('should return error for missing claude', () => {
    const errors = formatMissingClis({ huggingface: false, gemini: true })
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('HF_TOKEN and HF_MODEL are required')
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
