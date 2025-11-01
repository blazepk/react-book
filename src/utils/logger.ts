import winston from 'winston';
import chalk from 'chalk';
import { LogLevel } from '../types/index.js';

/**
 * Custom logger class with console and file logging
 */
export class Logger {
  private winston: winston.Logger;
  private verbose: boolean;

  constructor(verbose: boolean = false) {
    this.verbose = verbose;
    this.winston = this.createWinstonLogger();
  }

  /**
   * Create Winston logger instance
   */
  private createWinstonLogger(): winston.Logger {
    const logFormat = winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.json()
    );

    return winston.createLogger({
      level: this.verbose ? 'debug' : 'info',
      format: logFormat,
      transports: [
        // File transport for all logs
        new winston.transports.File({
          filename: 'crawler-error.log',
          level: 'error',
          maxsize: 5242880, // 5MB
          maxFiles: 5,
        }),
        new winston.transports.File({
          filename: 'crawler-combined.log',
          maxsize: 5242880, // 5MB
          maxFiles: 5,
        })
      ],
      // Don't exit on handled exceptions
      exitOnError: false
    });
  }

  /**
   * Log debug message
   */
  debug(message: string, ...args: unknown[]): void {
    if (this.verbose) {
      console.log(chalk.gray(`[DEBUG] ${message}`), ...args);
    }
    this.winston.debug(message, { args });
  }

  /**
   * Log info message
   */
  info(message: string, ...args: unknown[]): void {
    console.log(message, ...args);
    this.winston.info(message, { args });
  }

  /**
   * Log warning message
   */
  warn(message: string, ...args: unknown[]): void {
    console.warn(chalk.yellow(`[WARN] ${message}`), ...args);
    this.winston.warn(message, { args });
  }

  /**
   * Log error message
   */
  error(message: string, error?: unknown, ...args: unknown[]): void {
    console.error(chalk.red(`[ERROR] ${message}`), ...args);
    
    if (error) {
      if (error instanceof Error) {
        console.error(chalk.red(error.stack || error.message));
        this.winston.error(message, { 
          error: {
            name: error.name,
            message: error.message,
            stack: error.stack
          },
          args 
        });
      } else {
        console.error(chalk.red(String(error)));
        this.winston.error(message, { error: String(error), args });
      }
    } else {
      this.winston.error(message, { args });
    }
  }

  /**
   * Log with custom level
   */
  log(level: LogLevel, message: string, ...args: unknown[]): void {
    switch (level) {
      case 'debug':
        this.debug(message, ...args);
        break;
      case 'info':
        this.info(message, ...args);
        break;
      case 'warn':
        this.warn(message, ...args);
        break;
      case 'error':
        this.error(message, ...args);
        break;
    }
  }

  /**
   * Log progress information
   */
  progress(current: number, total: number, message?: string): void {
    const percentage = Math.round((current / total) * 100);
    const progressBar = this.createProgressBar(percentage);
    const progressMessage = message ? ` - ${message}` : '';
    
    // Use process.stdout.write to overwrite the same line
    process.stdout.write(`\r${progressBar} ${percentage}% (${current}/${total})${progressMessage}`);
    
    if (current === total) {
      process.stdout.write('\n'); // New line when complete
    }
  }

  /**
   * Create a simple progress bar
   */
  private createProgressBar(percentage: number, width: number = 20): string {
    const filled = Math.round((percentage / 100) * width);
    const empty = width - filled;
    
    const filledBar = chalk.green('█'.repeat(filled));
    const emptyBar = chalk.gray('░'.repeat(empty));
    
    return `[${filledBar}${emptyBar}]`;
  }

  /**
   * Log a separator line
   */
  separator(char: string = '-', length: number = 50): void {
    console.log(chalk.gray(char.repeat(length)));
  }

  /**
   * Log a header with styling
   */
  header(text: string): void {
    const border = '='.repeat(text.length + 4);
    console.log(chalk.blue(border));
    console.log(chalk.blue(`  ${text}  `));
    console.log(chalk.blue(border));
  }

  /**
   * Log success message with checkmark
   */
  success(message: string, ...args: unknown[]): void {
    console.log(chalk.green(`✅ ${message}`), ...args);
    this.winston.info(`SUCCESS: ${message}`, { args });
  }

  /**
   * Log failure message with X mark
   */
  failure(message: string, ...args: unknown[]): void {
    console.log(chalk.red(`❌ ${message}`), ...args);
    this.winston.error(`FAILURE: ${message}`, { args });
  }

  /**
   * Set verbose mode
   */
  setVerbose(verbose: boolean): void {
    this.verbose = verbose;
    this.winston.level = verbose ? 'debug' : 'info';
  }

  /**
   * Close the logger and flush any pending writes
   */
  close(): Promise<void> {
    return new Promise((resolve) => {
      this.winston.end(() => {
        resolve();
      });
    });
  }
}
