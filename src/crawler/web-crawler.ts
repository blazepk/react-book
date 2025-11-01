import { chromium, Browser, BrowserContext } from 'playwright';
import { Logger } from '../utils/logger.js';
import { PageData, BrowserConfig, CrawlerError, CrawlerErrorType, RetryConfig } from '../types/index.js';

/**
 * Web crawler class using Playwright
 */
export class WebCrawler {
  private logger: Logger;
  private config: BrowserConfig;
  private retryConfig: RetryConfig;
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;

  constructor(logger: Logger, config: BrowserConfig) {
    this.logger = logger;
    this.config = {
      viewport: { width: 1920, height: 1080 },
      ...config
    };
    this.retryConfig = {
      maxAttempts: 3,
      baseDelay: 1000,
      maxDelay: 10000,
      backoffFactor: 2
    };
  }

  /**
   * Initialize the browser and context
   */
  async initialize(): Promise<void> {
    try {
      this.logger.debug('Initializing browser...');
      
      this.browser = await chromium.launch({
        headless: this.config.headless,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu'
        ]
      });

      this.context = await this.browser.newContext({
        viewport: this.config.viewport || { width: 1920, height: 1080 },
        userAgent: this.config.userAgent,
        ignoreHTTPSErrors: true,
        extraHTTPHeaders: {
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Accept-Encoding': 'gzip, deflate',
          'DNT': '1',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1'
        }
      });

      this.logger.debug('Browser initialized successfully');
    } catch (error) {
      throw new CrawlerError(
        `Failed to initialize browser: ${error instanceof Error ? error.message : String(error)}`,
        CrawlerErrorType.BROWSER_ERROR
      );
    }
  }

  /**
   * Crawl a single page with retry logic
   */
  async crawlPage(url: string): Promise<PageData> {
    if (!this.browser || !this.context) {
      await this.initialize();
    }

    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.retryConfig.maxAttempts; attempt++) {
      try {
        this.logger.debug(`Attempt ${attempt}/${this.retryConfig.maxAttempts} for URL: ${url}`);
        
        const pageData = await this.crawlPageSingle(url);
        
        if (attempt > 1) {
          this.logger.info(`✅ Succeeded on attempt ${attempt} for: ${url}`);
        }
        
        return pageData;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        if (attempt < this.retryConfig.maxAttempts) {
          const delay = Math.min(
            this.retryConfig.baseDelay * Math.pow(this.retryConfig.backoffFactor, attempt - 1),
            this.retryConfig.maxDelay
          );
          
          this.logger.warn(`Attempt ${attempt} failed for ${url}, retrying in ${delay}ms: ${lastError.message}`);
          await this.delay(delay);
        }
      }
    }

    throw new CrawlerError(
      `Failed to crawl ${url} after ${this.retryConfig.maxAttempts} attempts: ${lastError?.message}`,
      this.getErrorType(lastError),
      url
    );
  }

  /**
   * Crawl a single page (single attempt)
   */
  private async crawlPageSingle(url: string): Promise<PageData> {
    const page = await this.context!.newPage();
    const startTime = Date.now();

    try {
      // Set up error handling
      page.on('pageerror', (error) => {
        this.logger.debug(`Page error for ${url}: ${error.message}`);
      });

      page.on('requestfailed', (request) => {
        this.logger.debug(`Request failed for ${url}: ${request.url()} - ${request.failure()?.errorText}`);
      });

      // Navigate to the page
      const response = await page.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: this.config.timeout
      });

      if (!response) {
        throw new CrawlerError(
          `No response received for URL: ${url}`,
          CrawlerErrorType.NETWORK_ERROR,
          url
        );
      }

      const statusCode = response.status();
      const finalUrl = response.url();

      // Check for HTTP errors
      if (statusCode >= 400) {
        throw new CrawlerError(
          `HTTP ${statusCode} error for URL: ${url}`,
          CrawlerErrorType.NETWORK_ERROR,
          url,
          statusCode
        );
      }

      // Wait for the page to be fully loaded
      await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {
        this.logger.debug(`Network idle timeout for ${url}, continuing anyway`);
      });

      // Get page data
      const title = await page.title().catch(() => 'Untitled');
      const html = await page.content();
      const loadTime = Date.now() - startTime;

      const pageData: PageData = {
        url,
        finalUrl,
        title,
        statusCode,
        loadTime,
        contentLength: html.length,
        html,
        timestamp: new Date()
      };

      this.logger.debug(`Successfully crawled ${url} (${statusCode}, ${loadTime}ms, ${html.length} chars)`);
      
      return pageData;

    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new CrawlerError(
          `Timeout while loading ${url}`,
          CrawlerErrorType.TIMEOUT_ERROR,
          url
        );
      }
      
      if (error instanceof CrawlerError) {
        throw error;
      }
      
      throw new CrawlerError(
        `Failed to crawl ${url}: ${error instanceof Error ? error.message : String(error)}`,
        CrawlerErrorType.NETWORK_ERROR,
        url
      );
    } finally {
      await page.close().catch(() => {
        this.logger.debug(`Failed to close page for ${url}`);
      });
    }
  }

  /**
   * Close the browser and cleanup
   */
  async close(): Promise<void> {
    try {
      if (this.context) {
        await this.context.close();
        this.context = null;
      }
      
      if (this.browser) {
        await this.browser.close();
        this.browser = null;
      }
      
      this.logger.debug('Browser closed successfully');
    } catch (error) {
      this.logger.warn(`Error closing browser: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Get error type based on the error
   */
  private getErrorType(error: Error | null): CrawlerErrorType {
    if (!error) return CrawlerErrorType.UNKNOWN_ERROR;

    if (error.name === 'TimeoutError') {
      return CrawlerErrorType.TIMEOUT_ERROR;
    }
    
    if (error.message.includes('net::')) {
      return CrawlerErrorType.NETWORK_ERROR;
    }
    
    if (error.message.includes('Browser')) {
      return CrawlerErrorType.BROWSER_ERROR;
    }
    
    return CrawlerErrorType.UNKNOWN_ERROR;
  }

  /**
   * Add delay
   */
  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Check if browser is initialized
   */
  isInitialized(): boolean {
    return this.browser !== null && this.context !== null;
  }
}
