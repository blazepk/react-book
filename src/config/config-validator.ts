import { z } from 'zod';
import { CrawlConfig, CrawlerError, CrawlerErrorType } from '../types/index.js';

/**
 * Zod schema for URL validation
 */
const urlSchema = z.string().url({
  message: 'Must be a valid HTTP or HTTPS URL'
}).refine((url) => {
  const parsed = new URL(url);
  return parsed.protocol === 'http:' || parsed.protocol === 'https:';
}, {
  message: 'URL must use HTTP or HTTPS protocol'
});

/**
 * Zod schema for the crawl configuration
 */
const crawlConfigSchema = z.object({
  paths: z.array(urlSchema).min(1, {
    message: 'At least one URL must be provided in the paths array'
  }).max(100, {
    message: 'Maximum of 100 URLs allowed in a single crawl'
  })
}).strict();

/**
 * Configuration validator class using Zod
 */
export class ConfigValidator {
  /**
   * Validate the raw configuration object
   */
  validate(rawConfig: unknown): CrawlConfig {
    try {
      // First, check if it's an object
      if (typeof rawConfig !== 'object' || rawConfig === null) {
        throw new CrawlerError(
          'Configuration must be a JSON object',
          CrawlerErrorType.CONFIG_VALIDATION
        );
      }

      // Validate using Zod schema
      const result = crawlConfigSchema.safeParse(rawConfig);
      
      if (!result.success) {
        const errors = this.formatZodErrors(result.error);
        throw new CrawlerError(
          `Configuration validation failed:\n${errors}`,
          CrawlerErrorType.CONFIG_VALIDATION
        );
      }

      // Additional custom validations
      this.performCustomValidations(result.data);

      return result.data;
    } catch (error) {
      if (error instanceof CrawlerError) {
        throw error;
      }
      
      throw new CrawlerError(
        `Unexpected error during configuration validation: ${error instanceof Error ? error.message : String(error)}`,
        CrawlerErrorType.CONFIG_VALIDATION
      );
    }
  }

  /**
   * Format Zod validation errors into a readable string
   */
  private formatZodErrors(error: z.ZodError): string {
    return error.issues.map((err: z.ZodIssue) => {
      const path = err.path.length > 0 ? `${err.path.join('.')}: ` : '';
      return `  - ${path}${err.message}`;
    }).join('\n');
  }

  /**
   * Perform additional custom validations
   */
  private performCustomValidations(config: CrawlConfig): void {
    // Check for duplicate URLs
    const uniqueUrls = new Set(config.paths);
    if (uniqueUrls.size !== config.paths.length) {
      const duplicates = this.findDuplicates(config.paths);
      throw new CrawlerError(
        `Duplicate URLs found in configuration: ${duplicates.join(', ')}`,
        CrawlerErrorType.CONFIG_VALIDATION
      );
    }

    // Validate each URL more thoroughly
    for (const url of config.paths) {
      this.validateUrlDetails(url);
    }
  }

  /**
   * Find duplicate URLs in the array
   */
  private findDuplicates(urls: string[]): string[] {
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    
    for (const url of urls) {
      if (seen.has(url)) {
        duplicates.add(url);
      } else {
        seen.add(url);
      }
    }
    
    return Array.from(duplicates);
  }

  /**
   * Validate URL details beyond basic format
   */
  private validateUrlDetails(url: string): void {
    try {
      const parsed = new URL(url);
      
      // Check for localhost/private IPs in production
      if (parsed.hostname === 'localhost' || 
          parsed.hostname === '127.0.0.1' || 
          parsed.hostname.startsWith('192.168.') ||
          parsed.hostname.startsWith('10.') ||
          parsed.hostname.startsWith('172.')) {
        console.warn(`Warning: Local/private URL detected: ${url}`);
      }
      
      // Check for suspicious ports
      const port = parsed.port;
      if (port && !['80', '443', '8080', '3000', '8000'].includes(port)) {
        console.warn(`Warning: Unusual port detected in URL: ${url}`);
      }
      
    } catch (error) {
      throw new CrawlerError(
        `Invalid URL format: ${url}`,
        CrawlerErrorType.CONFIG_VALIDATION
      );
    }
  }

  /**
   * Validate a single URL
   */
  validateUrl(url: string): boolean {
    try {
      urlSchema.parse(url);
      this.validateUrlDetails(url);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get example configuration
   */
  getExampleConfig(): CrawlConfig {
    return {
      paths: [
        'https://example.com',
        'https://example.com/page1',
        'https://jser.dev/2023-07-11-overall-of-react-internals'
      ]
    };
  }

  /**
   * Generate configuration template as JSON string
   */
  generateTemplate(): string {
    const example = this.getExampleConfig();
    return JSON.stringify(example, null, 2);
  }
}
