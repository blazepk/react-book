import path from 'path';
import fs from 'fs-extra';
import chalk from 'chalk';
import { ConfigValidator } from '../config/config-validator.js';
import { WebCrawler } from '../crawler/web-crawler.js';
import { ContentExtractor } from '../extractor/content-extractor.js';
import { FileOrganizer } from '../output/file-organizer.js';
import { Logger } from '../utils/logger.js';
import { CrawlConfig, CLIOptions, CrawlResult } from '../types/index.js';

/**
 * Main CLI class that orchestrates the crawling process
 */
export class CrawlerCLI {
  private logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  /**
   * Main entry point for the CLI
   */
  async run(options: CLIOptions): Promise<void> {
    this.logger.info(chalk.blue('🚀 Starting Playwright Crawler'));
    this.logger.info(`Config file: ${options.configFile}`);
    this.logger.info(`Output directory: ${options.outputDir}`);
    this.logger.info(`Headless mode: ${options.headless}`);

    try {
      // Step 1: Validate and load configuration
      const config = await this.loadAndValidateConfig(options.configFile);
      
      // Step 2: Ensure output directory exists
      await this.ensureOutputDirectory(options.outputDir);
      
      // Step 3: Initialize components
      const crawler = new WebCrawler(this.logger, {
        headless: options.headless,
        timeout: 30000,
        userAgent: 'Mozilla/5.0 (compatible; PlaywrightCrawler/1.0.0)'
      });
      
      const extractor = new ContentExtractor(this.logger);
      const organizer = new FileOrganizer(this.logger, options.outputDir);
      
      // Step 4: Perform crawling
      this.logger.info(chalk.green(`📡 Starting to crawl ${config.paths.length} URLs...`));
      const results: CrawlResult[] = [];
      
      for (let i = 0; i < config.paths.length; i++) {
        const url = config.paths[i]!;
        const progress = `[${i + 1}/${config.paths.length}]`;

        this.logger.info(chalk.cyan(`${progress} Crawling: ${url}`));

        try {
          const pageData = await crawler.crawlPage(url);
          const extractedContent = await extractor.extractContent(pageData);
          const result = await organizer.saveContent(extractedContent);

          results.push(result);
          this.logger.info(chalk.green(`${progress} ✅ Successfully processed: ${url}`));
        } catch (error) {
          this.logger.error(chalk.red(`${progress} ❌ Failed to process: ${url}`), error);
          results.push({
            url,
            success: false,
            error: error instanceof Error ? error.message : String(error),
            filePath: null,
            metadata: null
          });
        }
        
        // Add delay between requests to be respectful
        if (i < config.paths.length - 1) {
          await this.delay(1000);
        }
      }
      
      // Step 5: Generate summary
      await organizer.generateIndex(results);
      
      // Step 6: Cleanup
      await crawler.close();
      
      // Step 7: Display summary
      this.displaySummary(results);
      
    } catch (error) {
      this.logger.error(chalk.red('❌ Crawling failed:'), error);
      throw error;
    }
  }

  /**
   * Load and validate the configuration file
   */
  private async loadAndValidateConfig(configFilePath: string): Promise<CrawlConfig> {
    const resolvedPath = path.resolve(configFilePath);
    
    if (!await fs.pathExists(resolvedPath)) {
      throw new Error(`Configuration file not found: ${resolvedPath}`);
    }
    
    this.logger.debug(`Loading config from: ${resolvedPath}`);
    
    try {
      const configContent = await fs.readFile(resolvedPath, 'utf-8');
      const rawConfig = JSON.parse(configContent);
      
      const validator = new ConfigValidator();
      return validator.validate(rawConfig);
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(`Invalid JSON in configuration file: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Ensure the output directory exists
   */
  private async ensureOutputDirectory(outputDir: string): Promise<void> {
    const resolvedPath = path.resolve(outputDir);
    await fs.ensureDir(resolvedPath);
    this.logger.debug(`Output directory ensured: ${resolvedPath}`);
  }

  /**
   * Add delay between requests
   */
  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Display crawling summary
   */
  private displaySummary(results: CrawlResult[]): void {
    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;
    
    this.logger.info(chalk.blue('\n📊 Crawling Summary:'));
    this.logger.info(`Total URLs: ${results.length}`);
    this.logger.info(chalk.green(`Successful: ${successful}`));
    
    if (failed > 0) {
      this.logger.info(chalk.red(`Failed: ${failed}`));
      
      const failedUrls = results.filter(r => !r.success);
      this.logger.info(chalk.red('\nFailed URLs:'));
      failedUrls.forEach(result => {
        this.logger.info(chalk.red(`  - ${result.url}: ${result.error}`));
      });
    }
    
    const successfulResults = results.filter(r => r.success && r.filePath);
    if (successfulResults.length > 0) {
      this.logger.info(chalk.green('\nGenerated files:'));
      successfulResults.forEach(result => {
        this.logger.info(chalk.green(`  - ${result.filePath}`));

        // Show topic files if they exist
        if (result.topicFiles && result.topicFiles.length > 0) {
          this.logger.info(chalk.cyan(`    📄 Topic content files (${result.topicFiles.length}):`));
          result.topicFiles.forEach(topicFile => {
            this.logger.info(chalk.cyan(`      - ${topicFile.filePath} (${topicFile.wordCount} words)`));
          });
        }
      });
    }
    
    this.logger.info(chalk.blue('\n🎉 Crawling completed!'));
  }
}
