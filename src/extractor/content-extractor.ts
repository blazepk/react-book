import TurndownService from 'turndown';
import { JSDOM } from 'jsdom';
import { Logger } from '../utils/logger.js';
import { PageData, ExtractedContent, ContentMetadata, TopicContent, CrawlerError, CrawlerErrorType } from '../types/index.js';

/**
 * Content extraction engine
 */
export class ContentExtractor {
  private logger: Logger;
  private turndownService: TurndownService;

  constructor(logger: Logger) {
    this.logger = logger;
    this.turndownService = this.createTurndownService();
  }

  /**
   * Extract content from page data
   */
  async extractContent(pageData: PageData): Promise<ExtractedContent> {
    try {
      this.logger.debug(`Extracting content from: ${pageData.url}`);
      
      const dom = new JSDOM(pageData.html);
      const document = dom.window.document;
      
      // Use universal content extraction for all pages
      const extractedHtml = this.extractUniversalContent(document);
      
      // Convert to markdown
      const markdown = this.turndownService.turndown(extractedHtml);
      
      // Extract topics and categories
      const { category, topics } = this.extractTopicsAndCategories(document, pageData.url);

      // Extract individual topic contents
      const topicContents = this.extractTopicContents(document);

      // Generate metadata
      const metadata = this.generateMetadata(pageData, category, markdown);

      const extractedContent: ExtractedContent = {
        url: pageData.url,
        title: pageData.title,
        content: extractedHtml,
        markdown,
        category,
        topics,
        topicContents,
        metadata
      };
      
      this.logger.debug(`Content extracted: ${markdown.length} chars, ${topics?.length || 0} topics`);
      
      return extractedContent;
    } catch (error) {
      throw new CrawlerError(
        `Failed to extract content from ${pageData.url}: ${error instanceof Error ? error.message : String(error)}`,
        CrawlerErrorType.EXTRACTION_ERROR,
        pageData.url
      );
    }
  }

  /**
   * Universal content extraction that works across different website structures
   */
  private extractUniversalContent(document: Document): string {
    // Priority 1: Look for div.inner (common in jser.dev and similar sites)
    const innerDiv = document.querySelector('div.inner');
    if (innerDiv) {
      this.logger.debug('Found content in div.inner');
      return this.cleanContent(innerDiv).innerHTML;
    }

    // Priority 2: Look for main content areas
    const mainSelectors = [
      'main',
      'article',
      '.content',
      '.post-content',
      '.entry-content',
      '#content',
      '.main-content'
    ];

    for (const selector of mainSelectors) {
      const element = document.querySelector(selector);
      if (element) {
        this.logger.debug(`Found content using selector: ${selector}`);
        return this.cleanContent(element).innerHTML;
      }
    }

    // Fallback: extract from body but exclude navigation and footer
    this.logger.debug('Using fallback content extraction from body');
    return this.extractGeneralContent(document);
  }

  /**
   * Extract general content from any page
   */
  private extractGeneralContent(document: Document): string {
    // Priority order for content selectors
    const selectors = [
      'article',
      'main',
      '[role="main"]',
      '.content',
      '.post-content',
      '.entry-content',
      '.article-content',
      '#content',
      '#main-content',
      '.main-content'
    ];
    
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element && this.hasSignificantContent(element)) {
        this.logger.debug(`Content extracted using selector: ${selector}`);
        return this.cleanContent(element).innerHTML;
      }
    }
    
    // Fallback: extract from body, excluding navigation and footer
    this.logger.debug('Using fallback body content extraction');
    const body = document.body;
    if (body) {
      const cleaned = this.cleanContent(body.cloneNode(true) as Element);
      return cleaned.innerHTML;
    }
    
    return document.documentElement.innerHTML;
  }

  /**
   * Extract individual topic contents based on heading structure
   */
  private extractTopicContents(document: Document): TopicContent[] {
    const topicContents: TopicContent[] = [];

    // Find all headings with IDs (h1-h6)
    const headings = document.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]');

    this.logger.debug(`Found ${headings.length} headings with IDs for topic extraction`);

    headings.forEach((heading, index) => {
      const id = heading.getAttribute('id');
      const title = heading.textContent?.trim();
      const level = parseInt(heading.tagName.substring(1)); // Extract number from h1, h2, etc.

      if (!id || !title) {
        return;
      }

      // Find content between this heading and the next heading of same or higher level
      const content = this.extractContentBetweenHeadings(heading, level, document);

      if (content.trim()) {
        const markdown = this.turndownService.turndown(content);
        const wordCount = this.countWords(markdown);

        topicContents.push({
          title,
          id,
          anchor: `#${id}`,
          content,
          markdown,
          wordCount,
          position: index + 1,
          level
        });

        this.logger.debug(`Extracted topic: "${title}" (${wordCount} words)`);
      }
    });

    return topicContents;
  }

  /**
   * Extract content between current heading and next heading of same or higher level
   */
  private extractContentBetweenHeadings(currentHeading: Element, currentLevel: number, document: Document): string {
    const contentElements: Element[] = [];
    let nextElement = currentHeading.nextElementSibling;

    while (nextElement) {
      // Check if this is a heading of same or higher level (lower number = higher level)
      const tagName = nextElement.tagName.toLowerCase();
      if (tagName.match(/^h[1-6]$/)) {
        const nextLevel = parseInt(tagName.substring(1));
        if (nextLevel <= currentLevel) {
          break; // Stop at next heading of same or higher level
        }
      }

      // Include this element in the content
      contentElements.push(nextElement);
      nextElement = nextElement.nextElementSibling;
    }

    // Convert elements to HTML
    const tempDiv = document.createElement('div');
    contentElements.forEach(element => {
      tempDiv.appendChild(element.cloneNode(true));
    });

    return this.cleanContent(tempDiv).innerHTML;
  }

  /**
   * Extract topics and categories from the page
   */
  private extractTopicsAndCategories(document: Document, url: string): { category?: string, topics?: string[] } {
    const topics: string[] = [];
    let category: string | undefined;
    
    // Extract from navigation lists and content areas
    const navSelectors = [
      'nav ul',
      '.navigation ul',
      '.menu ul',
      'div.inner ul',
      '.toc ul',
      '.table-of-contents ul',
      'aside ul',
      '.sidebar ul'
    ];

    navSelectors.forEach(selector => {
      const lists = document.querySelectorAll(selector);
      lists.forEach(list => {
        const items = list.querySelectorAll('li');
        items.forEach(item => {
          const text = item.textContent?.trim();
          if (text && text.length > 2 && text.length < 100) {
            topics.push(text);
          }
        });
      });
    });
    
    // Extract category from URL or page structure
    const urlParts = new URL(url).pathname.split('/').filter(part => part.length > 0);
    if (urlParts.length > 0) {
      category = urlParts[0];
    }
    
    // Extract from headings
    const headings = document.querySelectorAll('h1, h2, h3');
    headings.forEach(heading => {
      const text = heading.textContent?.trim();
      if (text && text.length > 2 && text.length < 100) {
        topics.push(text);
      }
    });
    
    // Remove duplicates and clean up
    const uniqueTopics = [...new Set(topics)]
      .filter(topic => topic.length > 2)
      .slice(0, 20); // Limit to 20 topics
    
    return {
      category,
      topics: uniqueTopics.length > 0 ? uniqueTopics : undefined
    };
  }

  /**
   * Generate content metadata
   */
  private generateMetadata(pageData: PageData, category: string | undefined, markdown: string): ContentMetadata {
    const url = new URL(pageData.url);
    const domain = url.hostname;
    const slug = this.generateSlug(pageData.title);
    
    return {
      originalUrl: pageData.url,
      extractionDate: new Date(),
      pageTitle: pageData.title,
      category,
      domain,
      slug,
      wordCount: this.countWords(markdown),
      hasCodeBlocks: markdown.includes('```'),
      hasImages: markdown.includes('!['),
      hasLinks: markdown.includes('[')
    };
  }

  /**
   * Clean content by removing unwanted elements
   */
  private cleanContent(element: Element): Element {
    const unwantedSelectors = [
      'nav', 'header', 'footer', 'aside',
      '.navigation', '.nav', '.menu',
      '.sidebar', '.widget', '.advertisement',
      '.social', '.share', '.comments',
      'script', 'style', 'noscript'
    ];
    
    unwantedSelectors.forEach(selector => {
      const elements = element.querySelectorAll(selector);
      elements.forEach(el => el.remove());
    });
    
    return element;
  }

  /**
   * Check if element has significant content
   */
  private hasSignificantContent(element: Element): boolean {
    const text = element.textContent || '';
    return text.trim().length > 100;
  }

  /**
   * Create configured Turndown service
   */
  private createTurndownService(): TurndownService {
    const turndown = new TurndownService({
      headingStyle: 'atx',
      codeBlockStyle: 'fenced',
      fence: '```',
      emDelimiter: '*',
      strongDelimiter: '**',
      linkStyle: 'inlined',
      linkReferenceStyle: 'full'
    });
    
    // Preserve code blocks
    turndown.addRule('codeBlock', {
      filter: ['pre'],
      replacement: (content: string, node: any) => {
        const code = (node as Element).querySelector('code');
        const language = code?.className.match(/language-(\w+)/)?.[1] || '';
        return `\n\n\`\`\`${language}\n${content}\n\`\`\`\n\n`;
      }
    });
    
    return turndown;
  }

  /**
   * Generate URL-friendly slug from title
   */
  private generateSlug(title: string): string {
    return title
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim()
      .substring(0, 50);
  }

  /**
   * Count words in text
   */
  private countWords(text: string): number {
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  }
}
