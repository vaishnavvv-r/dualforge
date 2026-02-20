import { describe, it, expect } from 'vitest'
import { parseSpec, SpecParseError } from './spec-parser.js'

const validSpec = `
project:
  name: TestApp
  description: A test application
  version: "1.0.0"

stack:
  language: TypeScript
  runtime: Node.js 20

architecture:
  pattern: clean-architecture
  description: Layered architecture

modules:
  - id: core
    name: Core Module
    path: src/core/
    depends_on: []
    description: Core business logic
    deliverables:
      - Entity definitions
      - Use cases
    test_requirements:
      - Unit test each entity
      - Test use case logic

  - id: api
    name: API Layer
    path: src/api/
    depends_on:
      - core
    description: REST API endpoints
    deliverables:
      - Route handlers
      - Middleware
    test_requirements:
      - Integration tests for endpoints

validation_rules:
  max_iterations: 5
  approval_threshold: 8
  required_checks:
    - tests_pass
    - no_critical_issues
`

describe('parseSpec', () => {
  it('should parse a valid spec', () => {
    const result = parseSpec(validSpec)

    expect(result.project.name).toBe('TestApp')
    expect(result.project.description).toBe('A test application')
    expect(result.project.version).toBe('1.0.0')
    expect(result.stack.language).toBe('TypeScript')
    expect(result.stack.runtime).toBe('Node.js 20')
    expect(result.architecture.pattern).toBe('clean-architecture')
    expect(result.modules).toHaveLength(2)
    expect(result.modules[0].id).toBe('core')
    expect(result.modules[0].depends_on).toEqual([])
    expect(result.modules[1].id).toBe('api')
    expect(result.modules[1].depends_on).toEqual(['core'])
    expect(result.validation_rules.max_iterations).toBe(5)
    expect(result.validation_rules.approval_threshold).toBe(8)
  })

  it('should use default validation_rules when not provided', () => {
    const specWithoutRules = `
project:
  name: TestApp
  description: A test app
  version: "1.0.0"
stack:
  language: TypeScript
  runtime: Node.js
architecture:
  pattern: mvc
modules:
  - id: core
    name: Core
    path: src/
    depends_on: []
    description: Core module
    deliverables: [code]
    test_requirements: [tests]
`
    const result = parseSpec(specWithoutRules)
    expect(result.validation_rules.max_iterations).toBe(5)
    expect(result.validation_rules.approval_threshold).toBe(8)
    expect(result.validation_rules.required_checks).toEqual(['tests_pass', 'no_critical_issues'])
  })

  it('should throw on empty content', () => {
    expect(() => parseSpec('')).toThrow(SpecParseError)
  })

  it('should throw when project is missing', () => {
    const spec = `
stack:
  language: TypeScript
  runtime: Node.js
architecture:
  pattern: mvc
modules:
  - id: core
    name: Core
    path: src/
    depends_on: []
    description: Core
    deliverables: [code]
    test_requirements: [tests]
`
    expect(() => parseSpec(spec)).toThrow('Missing required field: project')
  })

  it('should throw when project.name is missing', () => {
    const spec = `
project:
  description: A test app
  version: "1.0.0"
stack:
  language: TypeScript
  runtime: Node.js
architecture:
  pattern: mvc
modules:
  - id: core
    name: Core
    path: src/
    depends_on: []
    description: Core
    deliverables: [code]
    test_requirements: [tests]
`
    expect(() => parseSpec(spec)).toThrow('Missing required field: project.name')
  })

  it('should throw when stack is missing', () => {
    const spec = `
project:
  name: TestApp
  description: A test app
  version: "1.0.0"
architecture:
  pattern: mvc
modules:
  - id: core
    name: Core
    path: src/
    depends_on: []
    description: Core
    deliverables: [code]
    test_requirements: [tests]
`
    expect(() => parseSpec(spec)).toThrow('Missing required field: stack')
  })

  it('should throw when modules is not an array', () => {
    const spec = `
project:
  name: TestApp
  description: A test app
  version: "1.0.0"
stack:
  language: TypeScript
  runtime: Node.js
architecture:
  pattern: mvc
modules: invalid
`
    expect(() => parseSpec(spec)).toThrow('modules (must be an array)')
  })

  it('should throw on empty modules array', () => {
    const spec = `
project:
  name: TestApp
  description: A test app
  version: "1.0.0"
stack:
  language: TypeScript
  runtime: Node.js
architecture:
  pattern: mvc
modules: []
`
    expect(() => parseSpec(spec)).toThrow('modules array must not be empty')
  })

  it('should throw when a module has missing fields', () => {
    const spec = `
project:
  name: TestApp
  description: A test app
  version: "1.0.0"
stack:
  language: TypeScript
  runtime: Node.js
architecture:
  pattern: mvc
modules:
  - id: core
    path: src/
    depends_on: []
    description: Core
    deliverables: [code]
    test_requirements: [tests]
`
    expect(() => parseSpec(spec)).toThrow('modules[0].name')
  })

  it('should throw on duplicate module IDs', () => {
    const spec = `
project:
  name: TestApp
  description: A test app
  version: "1.0.0"
stack:
  language: TypeScript
  runtime: Node.js
architecture:
  pattern: mvc
modules:
  - id: core
    name: Core
    path: src/
    depends_on: []
    description: Core
    deliverables: [code]
    test_requirements: [tests]
  - id: core
    name: Core Copy
    path: src/copy/
    depends_on: []
    description: Another core
    deliverables: [code]
    test_requirements: [tests]
`
    expect(() => parseSpec(spec)).toThrow('Duplicate module id: "core"')
  })

  it('should throw when a dependency references a non-existent module', () => {
    const spec = `
project:
  name: TestApp
  description: A test app
  version: "1.0.0"
stack:
  language: TypeScript
  runtime: Node.js
architecture:
  pattern: mvc
modules:
  - id: core
    name: Core
    path: src/
    depends_on:
      - nonexistent
    description: Core
    deliverables: [code]
    test_requirements: [tests]
`
    expect(() => parseSpec(spec)).toThrow('depends on "nonexistent", which does not exist')
  })

  it('should detect circular dependencies', () => {
    const spec = `
project:
  name: TestApp
  description: A test app
  version: "1.0.0"
stack:
  language: TypeScript
  runtime: Node.js
architecture:
  pattern: mvc
modules:
  - id: a
    name: Module A
    path: src/a/
    depends_on: [b]
    description: Module A
    deliverables: [code]
    test_requirements: [tests]
  - id: b
    name: Module B
    path: src/b/
    depends_on: [a]
    description: Module B
    deliverables: [code]
    test_requirements: [tests]
`
    expect(() => parseSpec(spec)).toThrow('Circular dependency detected')
  })

  it('should detect 3-node circular dependencies', () => {
    const spec = `
project:
  name: TestApp
  description: A test app
  version: "1.0.0"
stack:
  language: TypeScript
  runtime: Node.js
architecture:
  pattern: mvc
modules:
  - id: a
    name: Module A
    path: src/a/
    depends_on: [c]
    description: Module A
    deliverables: [code]
    test_requirements: [tests]
  - id: b
    name: Module B
    path: src/b/
    depends_on: [a]
    description: Module B
    deliverables: [code]
    test_requirements: [tests]
  - id: c
    name: Module C
    path: src/c/
    depends_on: [b]
    description: Module C
    deliverables: [code]
    test_requirements: [tests]
`
    expect(() => parseSpec(spec)).toThrow('Circular dependency detected')
  })
})
