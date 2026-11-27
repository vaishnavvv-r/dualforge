import 'dotenv/config'
import { Command } from 'commander'
import { init } from '../src/commands/init.js'
import { run } from '../src/commands/run.js'
import { status } from '../src/commands/status.js'
import { resume } from '../src/commands/resume.js'
import { report } from '../src/commands/report.js'
import { approve } from '../src/commands/approve.js'

const program = new Command()
  .name('dualforge')
  .description('Dual-agent AI coding pipeline: Hugging Face codes, Gemini validates')
  .version('1.0.0')

program
  .command('init')
  .description('Initialize DualForge in current directory')
  .action(init)

program
  .command('run')
  .description('Run the full pipeline')
  .action(run)

program
  .command('status')
  .description('Show pipeline progress')
  .action(status)

program
  .command('resume')
  .description('Resume from last checkpoint')
  .action(resume)

program
  .command('report <module>')
  .description('Show validation reports for a module')
  .action(report)

program
  .command('approve <module>')
  .description('Manually approve a module')
  .action(approve)

program.parse()
