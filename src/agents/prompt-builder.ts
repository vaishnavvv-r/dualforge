import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { ModuleConfig } from '../spec/spec-types.js'
import type { FeedbackReport } from '../state/feedback-manager.js'

export interface TestResult {
  passed: boolean
  output: string
  testsRun: number
  testsPassed: number
  coverage?: string
}

export class PromptBuilder {
  private baseDir: string

  constructor(baseDir: string) {
    this.baseDir = baseDir
  }

  async buildCoderPrompt(
    module: ModuleConfig,
    round: number,
    feedback: FeedbackReport | null
  ): Promise<string> {
    const template = await this.loadTemplate('CODER.md')
    const parts: string[] = []

    if (template) {
      parts.push(template)
      parts.push('')
    } else {
      parts.push('You are the Coder agent in DualForge. Your job is to implement a module.')
      parts.push('')
    }

    parts.push(`## Module: ${module.id}`)
    parts.push(`Description: ${module.description}`)
    parts.push(`Path: ${module.path}`)
    parts.push('')

    parts.push('## Deliverables')
    for (const d of module.deliverables) {
      parts.push(`- ${d}`)
    }
    parts.push('')

    parts.push('## Test Requirements')
    for (const t of module.test_requirements) {
      parts.push(`- ${t}`)
    }
    parts.push('')

    parts.push('## Instructions')
    parts.push(`1. Create all files in ${module.path}`)
    parts.push(`2. Write tests in ${module.path}__tests__/`)
    parts.push(`3. Run tests with: npm test -- --filter=${module.path}`)
    parts.push('4. Ensure ALL tests pass before finishing')

    if (round > 1 && feedback) {
      parts.push('')
      parts.push(`## Feedback From Validator (Round ${feedback.round}, Score: ${feedback.score}/10)`)
      parts.push(feedback.content)
      parts.push('')
      parts.push('FIX ALL CRITICAL ISSUES. Re-run tests.')
    }

    return parts.join('\n')
  }

  async buildValidatorPrompt(
    module: ModuleConfig,
    round: number,
    testResult: TestResult | null
  ): Promise<string> {
    const template = await this.loadTemplate('VALIDATOR.md')
    const parts: string[] = []

    if (template) {
      parts.push(template)
      parts.push('')
    } else {
      parts.push('You are the Validator agent in DualForge. Review the code written by the Coder.')
      parts.push('')
    }

    parts.push(`## Module: ${module.id}`)
    parts.push(`Description: ${module.description}`)
    parts.push(`Path: ${module.path}`)
    parts.push('')

    parts.push('## What Was Required (from spec)')
    for (const d of module.deliverables) {
      parts.push(`- ${d}`)
    }
    parts.push('')

    if (testResult) {
      parts.push('## Test Results')
      parts.push(`${testResult.testsPassed}/${testResult.testsRun} tests passed`)
      if (testResult.coverage) {
        parts.push(`Coverage: ${testResult.coverage}`)
      }
      if (!testResult.passed) {
        parts.push('')
        parts.push('### Test Output')
        parts.push('```')
        parts.push(testResult.output)
        parts.push('```')
      }
      parts.push('')
    }

    parts.push('## Your Job')
    parts.push(`1. Read ALL files in ${module.path}`)
    parts.push('2. Check: Does the code fulfill the spec requirements?')
    parts.push('3. Check: Are tests meaningful (not trivially passing)?')
    parts.push('4. Check: TypeScript quality, error handling, security')
    parts.push('5. Score 1-10')
    parts.push(`6. Write your review to .dualforge/feedback/${module.id}-r${round}.md`)
    parts.push('')

    parts.push('## Output Format (write this EXACTLY)')
    parts.push(`# Validation Report: ${module.id} — Round ${round}`)
    parts.push('## Score: X/10')
    parts.push('## Status: APPROVED | NEEDS_REVISION')
    parts.push('## Issues Found')
    parts.push('### Critical (must fix)')
    parts.push('- description')
    parts.push('### Improvements (should fix)')
    parts.push('- description')
    parts.push('## What Was Done Well')
    parts.push('- description')
    parts.push('## Instructions For Next Round')
    parts.push('- specific steps')

    return parts.join('\n')
  }

  private async loadTemplate(filename: string): Promise<string | null> {
    const templatePath = join(this.baseDir, '.dualforge', 'prompts', filename)
    if (!existsSync(templatePath)) {
      return null
    }
    return readFile(templatePath, 'utf-8')
  }
}
