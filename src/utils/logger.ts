import chalk from 'chalk'
import ora, { type Ora } from 'ora'

export class Logger {
  private spinner: Ora | null = null

  info(message: string): void {
    this.clearSpinner()
    console.log(chalk.blue('ℹ'), message)
  }

  success(message: string): void {
    this.clearSpinner()
    console.log(chalk.green('✔'), message)
  }

  warn(message: string): void {
    this.clearSpinner()
    console.log(chalk.yellow('⚠'), message)
  }

  error(message: string): void {
    this.clearSpinner()
    console.log(chalk.red('✖'), message)
  }

  startSpinner(message: string): void {
    this.clearSpinner()
    this.spinner = ora(message).start()
  }

  stopSpinner(message?: string): void {
    if (this.spinner) {
      if (message) {
        this.spinner.succeed(message)
      } else {
        this.spinner.stop()
      }
      this.spinner = null
    }
  }

  failSpinner(message: string): void {
    if (this.spinner) {
      this.spinner.fail(message)
      this.spinner = null
    }
  }

  table(headers: string[], rows: string[][]): void {
    const colWidths = headers.map((h, i) =>
      Math.max(h.length, ...rows.map((r) => (r[i] || '').length))
    )

    const separator = colWidths.map((w) => '─'.repeat(w + 2)).join('┼')
    const formatRow = (row: string[]) =>
      row.map((cell, i) => ` ${(cell || '').padEnd(colWidths[i])} `).join('│')

    console.log(chalk.bold(formatRow(headers)))
    console.log(separator)
    for (const row of rows) {
      console.log(formatRow(row))
    }
  }

  private clearSpinner(): void {
    if (this.spinner) {
      this.spinner.stop()
      this.spinner = null
    }
  }
}

export const logger = new Logger()
