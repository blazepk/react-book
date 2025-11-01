/**
 * Configuration structure for the crawler
 */
export interface CrawlConfig {
  paths: string[];
}

/**
 * CLI options passed from commander
 */
export interface CLIOptions {
  configFile: string;
  outputDir: string;
  verbose: boolean;
  headless: boolean;
}

/**
 * Browser configuration options
 */
export interface BrowserConfig {
  headless: boolean;
  timeout: number;
  userAgent: string;
  viewport?: {
    width: number;
    height: number;
  };
}

/**
 * Raw page data from crawling
 */
export interface PageData {
  url: string;
  finalUrl: string;
  title: string;
  statusCode: number;
  loadTime: number;
  contentLength: number;
  html: string;
  timestamp: Date;
}

/**
 * Individual topic content extracted from a page
 */
export interface TopicContent {
  title: string;
  id: string;
  anchor: string;
  content: string;
  markdown: string;
  wordCount: number;
  position: number;
  level: number; // heading level (1-6)
}

/**
 * Extracted content from a page
 */
export interface ExtractedContent {
  url: string;
  title: string;
  content: string;
  markdown: string;
  category?: string;
  topics?: string[];
  topicContents?: TopicContent[];
  metadata: ContentMetadata;
}

/**
 * Metadata for extracted content
 */
export interface ContentMetadata {
  originalUrl: string;
  extractionDate: Date;
  pageTitle: string;
  category?: string;
  domain: string;
  slug: string;
  wordCount: number;
  hasCodeBlocks: boolean;
  hasImages: boolean;
  hasLinks: boolean;
}

/**
 * Result of saving a topic content file
 */
export interface TopicFileResult {
  topicTitle: string;
  topicId: string;
  filePath: string;
  wordCount: number;
}

/**
 * Result of crawling and processing a single URL
 */
export interface CrawlResult {
  url: string;
  success: boolean;
  error?: string;
  filePath: string | null;
  topicFiles?: TopicFileResult[];
  metadata: ContentMetadata | null;
}

/**
 * Progress tracking information
 */
export interface ProgressInfo {
  current: number;
  total: number;
  percentage: number;
  eta?: number;
  startTime: Date;
}

/**
 * Retry configuration
 */
export interface RetryConfig {
  maxAttempts: number;
  baseDelay: number;
  maxDelay: number;
  backoffFactor: number;
}

/**
 * Rate limiting configuration
 */
export interface RateLimitConfig {
  requestsPerSecond: number;
  burstLimit: number;
}

/**
 * Content extraction configuration
 */
export interface ExtractionConfig {
  selectors: {
    main?: string;
    article?: string;
    content?: string;
    navigation?: string;
  };
  removeElements?: string[];
  preserveElements?: string[];
}

/**
 * File organization configuration
 */
export interface FileOrgConfig {
  outputDir: string;
  createDomainFolders: boolean;
  createCategoryFolders: boolean;
  fileNamingStrategy: 'title' | 'slug' | 'timestamp';
  maxFileNameLength: number;
}

/**
 * Logger levels
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * Error types for better error handling
 */
export enum CrawlerErrorType {
  CONFIG_VALIDATION = 'CONFIG_VALIDATION',
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT_ERROR = 'TIMEOUT_ERROR',
  BROWSER_ERROR = 'BROWSER_ERROR',
  EXTRACTION_ERROR = 'EXTRACTION_ERROR',
  FILE_SYSTEM_ERROR = 'FILE_SYSTEM_ERROR',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR'
}

/**
 * Custom error class for crawler errors
 */
export class CrawlerError extends Error {
  public readonly type: CrawlerErrorType;
  public readonly url?: string;
  public readonly statusCode?: number;

  constructor(
    message: string,
    type: CrawlerErrorType = CrawlerErrorType.UNKNOWN_ERROR,
    url?: string,
    statusCode?: number
  ) {
    super(message);
    this.name = 'CrawlerError';
    this.type = type;
    this.url = url || undefined;
    this.statusCode = statusCode || undefined;
  }
}
