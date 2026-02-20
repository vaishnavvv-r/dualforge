import { mkdir, copyFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { logger } from '../utils/logger.js'

const TEMPLATE_FILES = [
  { src: 'spec.template.yaml', dest: 'spec.yaml' },
  { src: 'config.template.yaml', dest: 'config.yaml' },
]

const PROMPT_FILES = [
  { src: 'CODER.md', dest: 'CODER.md' },
  { src: 'VALIDATOR.md', dest: 'VALIDATOR.md' },
]

export async function init(): Promise<void> {
  const cwd = process.cwd()
  const dualforgeDir = join(cwd, '.dualforge')

  if (existsSync(dualforgeDir)) {
    logger.warn('.dualforge/ directory already exists. Skipping initialization.')
    return
  }

  // Create directories
  const dirs = [
    dualforgeDir,
    join(dualforgeDir, 'feedback'),
    join(dualforgeDir, 'logs'),
    join(dualforgeDir, 'prompts'),
  ]

  for (const dir of dirs) {
    await mkdir(dir, { recursive: true })
  }

  // Find templates directory
  const templatesDir = findTemplatesDir()

  // Copy template files to .dualforge/
  for (const file of TEMPLATE_FILES) {
    const srcPath = join(templatesDir, file.src)
    const destPath = join(dualforgeDir, file.dest)
    if (existsSync(srcPath)) {
      await copyFile(srcPath, destPath)
    } else {
      await writeFile(destPath, getDefaultTemplate(file.src), 'utf-8')
    }
  }

  // Copy prompt files to .dualforge/prompts/
  for (const file of PROMPT_FILES) {
    const srcPath = join(templatesDir, file.src)
    const destPath = join(dualforgeDir, 'prompts', file.dest)
    if (existsSync(srcPath)) {
      await copyFile(srcPath, destPath)
    } else {
      await writeFile(destPath, getDefaultTemplate(file.src), 'utf-8')
    }
  }

  logger.success('DualForge initialized!')
  logger.info('Created .dualforge/ directory with:')
  logger.info('  - spec.yaml          (edit this to describe your project)')
  logger.info('  - config.yaml        (pipeline settings)')
  logger.info('  - prompts/CODER.md   (coder agent instructions)')
  logger.info('  - prompts/VALIDATOR.md (validator agent instructions)')
  logger.info('  - feedback/          (validation reports)')
  logger.info('  - logs/              (agent logs)')
  logger.info('')
  logger.info('Next: Edit .dualforge/spec.yaml to describe your project, then run: dualforge run')
}

function findTemplatesDir(): string {
  // Try relative to this file (in dist/)
  const thisDir = dirname(fileURLToPath(import.meta.url))
  const candidates = [
    join(thisDir, '..', 'templates'),
    join(thisDir, '..', '..', 'templates'),
    join(thisDir, '..', 'src', 'templates'),
    join(thisDir, 'templates'),
  ]
  for (const dir of candidates) {
    if (existsSync(dir)) {
      return dir
    }
  }
  return join(thisDir, '..', 'templates')
}

function getDefaultTemplate(filename: string): string {
  switch (filename) {
    case 'spec.template.yaml':
      return `# DualForge Project Specification
# Edit this file to describe your project

project:
  name: my-project
  description: "Describe your project here"
  version: "1.0.0"

stack:
  language: TypeScript
  runtime: "Node.js 20"
  framework: ""
  testing: vitest

architecture:
  pattern: clean-architecture
  description: "Describe your architecture"

modules:
  - id: core
    name: Core Module
    path: src/core/
    depends_on: []
    description: "Core business logic"
    deliverables:
      - "Entity definitions"
      - "Use cases"
    test_requirements:
      - "Unit test each entity"
      - "Test use case logic"

validation_rules:
  max_iterations: 5
  approval_threshold: 8
  required_checks:
    - tests_pass
    - no_critical_issues
`
    case 'config.template.yaml':
      return `# DualForge Pipeline Configuration

coder:
  agent: claude
  command: "claude"
  flags: ["-p", "--dangerously-skip-permissions"]
  timeout: 1800000  # 30 minutes

validator:
  agent: gemini
  command: "gemini"
  flags: ["-p", "--yolo"]
  timeout: 1800000  # 30 minutes

pipeline:
  max_iterations: 5
  approval_threshold: 8
  test_command: "npm test"
  auto_resume: true
`
    case 'CODER.md':
      return `# DualForge Coder Agent Instructions

You are the **Coder** agent in a DualForge pipeline. Your job is to implement code modules according to a specification.

## Rules
1. Implement EXACTLY what the spec says — no more, no less.
2. Write tests for everything. Run them. They must ALL pass.
3. When you get feedback from the Validator, fix EVERY issue — don't skip any.
4. Write clean TypeScript. No \`any\` types. Handle errors properly.
5. Create files in the exact paths the spec defines.
6. Use meaningful variable names and keep functions small.
7. Add error handling at system boundaries.

## Process
1. Read the module spec carefully.
2. Create all required files.
3. Write comprehensive tests.
4. Run tests and fix any failures.
5. If this is round 2+, address ALL feedback from the Validator.
`
    case 'VALIDATOR.md':
      return `# DualForge Validator Agent Instructions

You are the **Validator** agent in a DualForge pipeline. Your job is to review code, NOT write it.

## Scoring Rubric (1-10)
- **Correctness (30%)**: Does the code match the spec? Are all deliverables present?
- **Code Quality (25%)**: TypeScript quality, no \`any\`, clean architecture, error handling.
- **Tests (25%)**: Are tests meaningful? Good coverage? Not trivially passing?
- **Security (20%)**: Input validation, no injection risks, safe error messages.

## Rules
1. Read ALL files in the module path.
2. Check every deliverable against the spec.
3. Verify tests are real (not just \`expect(true).toBe(true)\`).
4. Be specific in feedback — file names, line numbers, concrete suggestions.
5. Score >= 8 with no critical issues = APPROVED.
6. Write your review to the feedback file in the exact format specified.

## Output Format
Write to \`.dualforge/feedback/{module-id}-r{round}.md\`:

\`\`\`
# Validation Report: {module-id} — Round {round}
## Score: X/10
## Status: APPROVED | NEEDS_REVISION
## Issues Found
### Critical (must fix)
- description
### Improvements (should fix)
- description
## What Was Done Well
- description
## Instructions For Next Round
- specific steps
\`\`\`
`
    default:
      return ''
  }
}
