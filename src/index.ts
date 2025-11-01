#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { CrawlerCLI } from './cli/crawler-cli.js';
import { Logger } from './utils/logger.js';

const program = new Command();

program
  .name('playwright-crawler')
  .description('A CLI tool for web crawling and content extraction using Playwright')
  .version('1.0.0')
  .argument('<config-file>', 'Path to the configuration JSON file')
  .option('-o, --output-dir <dir>', 'Output directory for extracted content', './content')
  .option('-v, --verbose', 'Enable verbose logging', false)
  .option('--headless', 'Run browser in headless mode', true)
  .option('--no-headless', 'Run browser in non-headless mode')
  .helpOption('-h, --help', 'Display help for command')
  .addHelpText('after', `
Examples:
  $ playwright-crawler crawl.json
  $ playwright-crawler config/sites.json --output-dir ./extracted --verbose
  $ playwright-crawler crawl.json --no-headless
  $ npx playwright-crawler crawl.json --output-dir ./content

Configuration file format:
  {
    "paths": [
      "https://example1.com",
      "https://example2.com/page",
      "https://jser.dev/2023-07-11-overall-of-react-internals"
    ]
  }

For more information, visit: https://github.com/your-repo/playwright-crawler
`)
  .action(async (configFile: string, options) => {
    try {
      const logger = new Logger(options.verbose);
      const cli = new CrawlerCLI(logger);
      
      await cli.run({
        configFile,
        outputDir: options.outputDir,
        verbose: options.verbose,
        headless: options.headless
      });
    } catch (error) {
      console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

// Handle uncaught exceptions and unhandled rejections
process.on('uncaughtException', (error) => {
  console.error(chalk.red('Uncaught Exception:'), error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error(chalk.red('Unhandled Rejection at:'), promise, chalk.red('reason:'), reason);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log(chalk.yellow('\nReceived SIGINT. Gracefully shutting down...'));
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log(chalk.yellow('\nReceived SIGTERM. Gracefully shutting down...'));
  process.exit(0);
});

program.parse();
