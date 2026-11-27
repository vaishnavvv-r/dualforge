# DualForge v1.1

> **Status: In Active Development** — This is v1.0 (MVP). Features are being added and refined.

DualForge is a CLI tool that orchestrates two AI coding agents in a loop:

- **OpenRouter** = the Coder (writes code + tests; free models can be selected)
- **Gemini CLI** = the Validator (reviews code, scores it, gives feedback)

They loop per-module until the Validator approves (score >= 8/10), then move to the next module. All communication happens through the filesystem — no servers, no databases.

```
spec.yaml → modules → coder → validator → loop → done
```

## Quick Start

```bash
# Install globally
npm install -g dualforge

# Initialize in your project
cd your-project
dualforge init

# Edit the spec to describe your project
# Then run the pipeline
dualforge run
```

## Prerequisites

- Node.js 20+
- `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` configured in the environment
- [Gemini CLI](https://www.npmjs.com/package/@google/gemini-cli) installed globally

## Commands

| Command | Description |
|---------|-------------|
| `dualforge init` | Scaffold `.dualforge/` directory with templates |
| `dualforge run` | Run the full coder → validator pipeline |
| `dualforge status` | Show progress table for all modules |
| `dualforge resume` | Continue from where a previous run left off |
| `dualforge report <module>` | View all validation feedback for a module |
| `dualforge approve <module>` | Manually approve a module (human override) |

## How It Works

1. You describe your project in `.dualforge/spec.yaml` — modules, deliverables, test requirements
2. DualForge sorts modules by dependency order
3. For each module, it runs a loop:
   - **OpenRouter** implements the module (writes code + tests)
   - Tests are run automatically
   - **Gemini CLI** reviews the code and scores it 1-10
   - If score >= 8 and no critical issues → **approved**, move to next module
   - If not → feedback is sent back to OpenRouter for another round
4. Max 5 rounds per module. If not approved by then, it's escalated for human review.

## Project Structure

```
.dualforge/
├── spec.yaml              # Your project specification
├── config.yaml            # Pipeline settings
├── state.json             # Progress tracking (auto-generated)
├── prompts/
│   ├── CODER.md           # Instructions for the OpenRouter coding agent
│   └── VALIDATOR.md       # Instructions for Gemini CLI
└── feedback/
    ├── core-r1.md         # Round 1 review
    └── core-r2.md         # Round 2 review
```

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Language | TypeScript (strict mode) |
| Runtime | Node.js 20+ |
| CLI Framework | Commander.js |
| Process Execution | execa |
| Terminal UI | ora + chalk |
| Testing | Vitest |
| Build | tsup |

## Development

```bash
git clone https://github.com/itsMeSaikrishna/dualforge.git
cd dualforge
npm install
npm test        # Run all 62 tests
npm run build   # Build to dist/
```

## Roadmap (v2+)

- [ ] Web dashboard
- [ ] Parallel module execution
- [ ] Custom agent support beyond OpenRouter + Gemini
- [ ] GitHub/GitLab integration
- [ ] Cost tracking
- [ ] Authentication & teams

## License

MIT
