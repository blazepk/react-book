import path from 'path';
import fs from 'fs-extra';
import { Logger } from '../utils/logger.js';
import { ExtractedContent, CrawlResult, TopicContent, TopicFileResult, CrawlerError, CrawlerErrorType } from '../types/index.js';

/**
 * File organization and output management
 */
export class FileOrganizer {
  private logger: Logger;
  private outputDir: string;

  constructor(logger: Logger, outputDir: string) {
    this.logger = logger;
    this.outputDir = path.resolve(outputDir);
  }

  /**
   * Save extracted content to organized file structure
   */
  async saveContent(content: ExtractedContent): Promise<CrawlResult> {
    try {
      // Generate file path for main content
      const filePath = await this.generateFilePath(content);

      // Ensure directory exists
      await fs.ensureDir(path.dirname(filePath));

      // Generate markdown content with metadata
      const markdownContent = this.generateMarkdownWithMetadata(content);

      // Write main file
      await fs.writeFile(filePath, markdownContent, 'utf-8');

      this.logger.debug(`Content saved to: ${filePath}`);

      // Save individual topic content files
      const topicFiles: TopicFileResult[] = [];
      if (content.topicContents && content.topicContents.length > 0) {
        for (const topicContent of content.topicContents) {
          const topicFileResult = await this.saveTopicContent(content, topicContent, path.dirname(filePath));
          topicFiles.push(topicFileResult);
        }

        this.logger.info(`📄 Saved ${topicFiles.length} topic content files for: ${content.url}`);
      }

      return {
        url: content.url,
        success: true,
        filePath: path.relative(process.cwd(), filePath),
        topicFiles: topicFiles.length > 0 ? topicFiles : undefined,
        metadata: content.metadata
      };
    } catch (error) {
      throw new CrawlerError(
        `Failed to save content for ${content.url}: ${error instanceof Error ? error.message : String(error)}`,
        CrawlerErrorType.FILE_SYSTEM_ERROR,
        content.url
      );
    }
  }

  /**
   * Save individual topic content file
   */
  private async saveTopicContent(
    mainContent: ExtractedContent,
    topicContent: TopicContent,
    directory: string
  ): Promise<TopicFileResult> {
    // Generate topic file name
    const baseSlug = mainContent.metadata.slug;
    const topicSlug = this.sanitizeFileName(topicContent.title);
    const fileName = `${baseSlug}-${topicSlug}.content.md`;
    const filePath = path.join(directory, fileName);

    // Generate topic markdown with metadata
    const topicMarkdown = this.generateTopicMarkdown(mainContent, topicContent);

    // Write topic file
    await fs.writeFile(filePath, topicMarkdown, 'utf-8');

    this.logger.debug(`Topic content saved to: ${filePath}`);

    return {
      topicTitle: topicContent.title,
      topicId: topicContent.id,
      filePath: path.relative(process.cwd(), filePath),
      wordCount: topicContent.wordCount
    };
  }

  /**
   * Generate markdown content for individual topic
   */
  private generateTopicMarkdown(mainContent: ExtractedContent, topicContent: TopicContent): string {
    const frontMatter = [
      '---',
      `title: "${topicContent.title.replace(/"/g, '\\"')}"`,
      `topic_id: "${topicContent.id}"`,
      `topic_anchor: "${topicContent.anchor}"`,
      `parent_page_title: "${mainContent.title.replace(/"/g, '\\"')}"`,
      `parent_page_url: "${mainContent.url}"`,
      `domain: "${mainContent.metadata.domain}"`,
      `extraction_date: "${mainContent.metadata.extractionDate.toISOString()}"`,
      `topic_word_count: ${topicContent.wordCount}`,
      `topic_position: ${topicContent.position}`,
      `heading_level: ${topicContent.level}`,
      `has_code_blocks: ${topicContent.markdown.includes('```')}`,
      `has_images: ${topicContent.markdown.includes('![')}`,
      `has_links: ${topicContent.markdown.includes('[')}`
    ];

    if (mainContent.metadata.category) {
      frontMatter.push(`category: "${mainContent.metadata.category}"`);
    }

    frontMatter.push('---', '');

    // Add topic navigation info
    const navigationInfo = [
      `# ${topicContent.title}`,
      '',
      `**Parent Page:** [${mainContent.title}](${path.basename(mainContent.metadata.slug)}.md)`,
      `**Topic Anchor:** ${topicContent.anchor}`,
      `**Position:** ${topicContent.position} of ${mainContent.topicContents?.length || 'unknown'}`,
      `**Heading Level:** H${topicContent.level}`,
      '',
      '---',
      ''
    ];

    return frontMatter.join('\n') + '\n' + navigationInfo.join('\n') + '\n' + topicContent.markdown;
  }

  /**
   * Generate organized file path
   */
  private async generateFilePath(content: ExtractedContent): Promise<string> {
    const domain = content.metadata.domain;
    const category = content.metadata.category;
    const slug = content.metadata.slug;
    
    // Create domain folder
    let filePath = path.join(this.outputDir, this.sanitizeFileName(domain));
    
    // Add category folder if available
    if (category) {
      filePath = path.join(filePath, this.sanitizeFileName(category));
    }
    
    // Generate unique filename
    const fileName = await this.generateUniqueFileName(filePath, slug);
    
    return path.join(filePath, fileName);
  }

  /**
   * Generate unique filename to avoid conflicts
   */
  private async generateUniqueFileName(dirPath: string, baseSlug: string): Promise<string> {
    const sanitizedSlug = this.sanitizeFileName(baseSlug);
    let fileName = `${sanitizedSlug}.md`;
    let counter = 1;
    
    while (await fs.pathExists(path.join(dirPath, fileName))) {
      fileName = `${sanitizedSlug}-${counter}.md`;
      counter++;
    }
    
    return fileName;
  }

  /**
   * Sanitize filename for cross-platform compatibility
   */
  private sanitizeFileName(name: string): string {
    return name
      .replace(/[<>:"/\\|?*]/g, '') // Remove invalid characters
      .replace(/\s+/g, '-') // Replace spaces with hyphens
      .replace(/-+/g, '-') // Replace multiple hyphens with single
      .replace(/^-|-$/g, '') // Remove leading/trailing hyphens
      .toLowerCase()
      .substring(0, 50) // Limit length
      .trim();
  }

  /**
   * Generate markdown content with metadata headers
   */
  private generateMarkdownWithMetadata(content: ExtractedContent): string {
    const metadata = content.metadata;
    const frontMatter = [
      '---',
      `title: "${content.title.replace(/"/g, '\\"')}"`,
      `url: "${content.url}"`,
      `domain: "${metadata.domain}"`,
      `extraction_date: "${metadata.extractionDate.toISOString()}"`,
      `word_count: ${metadata.wordCount}`,
      `has_code_blocks: ${metadata.hasCodeBlocks}`,
      `has_images: ${metadata.hasImages}`,
      `has_links: ${metadata.hasLinks}`
    ];
    
    if (metadata.category) {
      frontMatter.push(`category: "${metadata.category}"`);
    }
    
    if (content.topics && content.topics.length > 0) {
      frontMatter.push(`topics:`);
      content.topics.forEach(topic => {
        frontMatter.push(`  - "${topic.replace(/"/g, '\\"')}"`);
      });
    }
    
    frontMatter.push('---', '');
    
    return frontMatter.join('\n') + '\n' + content.markdown;
  }

  /**
   * Generate master index file
   */
  async generateIndex(results: CrawlResult[]): Promise<void> {
    try {
      const indexPath = path.join(this.outputDir, 'index.md');
      
      const successfulResults = results.filter(r => r.success && r.metadata);
      const failedResults = results.filter(r => !r.success);
      
      const indexContent = [
        '# Crawling Results Index',
        '',
        `Generated on: ${new Date().toISOString()}`,
        `Total URLs processed: ${results.length}`,
        `Successful extractions: ${successfulResults.length}`,
        `Failed extractions: ${failedResults.length}`,
        '',
        '## Successfully Extracted Content',
        ''
      ];
      
      // Group by domain
      const byDomain = this.groupByDomain(successfulResults);
      
      for (const [domain, domainResults] of Object.entries(byDomain)) {
        indexContent.push(`### ${domain}`);
        indexContent.push('');
        
        // Group by category within domain
        const byCategory = this.groupByCategory(domainResults);
        
        for (const [category, categoryResults] of Object.entries(byCategory)) {
          if (category !== 'undefined') {
            indexContent.push(`#### ${category}`);
            indexContent.push('');
          }
          
          categoryResults.forEach(result => {
            if (result.metadata && result.filePath) {
              const relativePath = result.filePath;
              indexContent.push(`- [${result.metadata.pageTitle}](${relativePath})`);
              indexContent.push(`  - URL: ${result.url}`);
              indexContent.push(`  - Words: ${result.metadata.wordCount}`);
              indexContent.push(`  - Extracted: ${result.metadata.extractionDate.toLocaleDateString()}`);

              // Add topic files if they exist
              if (result.topicFiles && result.topicFiles.length > 0) {
                indexContent.push(`  - **Topic Content Files (${result.topicFiles.length}):**`);
                result.topicFiles.forEach(topicFile => {
                  indexContent.push(`    - [${topicFile.topicTitle}](${topicFile.filePath}) (${topicFile.wordCount} words)`);
                });
              }

              indexContent.push('');
            }
          });
        }
      }
      
      // Add failed URLs section
      if (failedResults.length > 0) {
        indexContent.push('## Failed Extractions', '');
        failedResults.forEach(result => {
          indexContent.push(`- ${result.url}`);
          indexContent.push(`  - Error: ${result.error}`);
          indexContent.push('');
        });
      }
      
      // Add statistics
      indexContent.push('## Statistics', '');
      const totalWords = successfulResults.reduce((sum, r) => sum + (r.metadata?.wordCount || 0), 0);
      const withCodeBlocks = successfulResults.filter(r => r.metadata?.hasCodeBlocks).length;
      const withImages = successfulResults.filter(r => r.metadata?.hasImages).length;
      const withLinks = successfulResults.filter(r => r.metadata?.hasLinks).length;

      // Topic file statistics
      const totalTopicFiles = successfulResults.reduce((sum, r) => sum + (r.topicFiles?.length || 0), 0);
      const totalTopicWords = successfulResults.reduce((sum, r) => {
        return sum + (r.topicFiles?.reduce((topicSum, tf) => topicSum + tf.wordCount, 0) || 0);
      }, 0);

      indexContent.push(`- Total words extracted: ${totalWords.toLocaleString()}`);
      indexContent.push(`- Pages with code blocks: ${withCodeBlocks}`);
      indexContent.push(`- Pages with images: ${withImages}`);
      indexContent.push(`- Pages with links: ${withLinks}`);
      indexContent.push(`- Average words per page: ${Math.round(totalWords / successfulResults.length) || 0}`);
      indexContent.push(`- Total topic content files: ${totalTopicFiles}`);
      if (totalTopicFiles > 0) {
        indexContent.push(`- Total words in topic files: ${totalTopicWords.toLocaleString()}`);
        indexContent.push(`- Average words per topic: ${Math.round(totalTopicWords / totalTopicFiles) || 0}`);
      }
      
      await fs.writeFile(indexPath, indexContent.join('\n'), 'utf-8');
      
      this.logger.info(`📋 Index file generated: ${path.relative(process.cwd(), indexPath)}`);
    } catch (error) {
      this.logger.error('Failed to generate index file:', error);
    }
  }

  /**
   * Group results by domain
   */
  private groupByDomain(results: CrawlResult[]): Record<string, CrawlResult[]> {
    return results.reduce((groups, result) => {
      if (result.metadata) {
        const domain = result.metadata.domain;
        if (!groups[domain]) {
          groups[domain] = [];
        }
        groups[domain].push(result);
      }
      return groups;
    }, {} as Record<string, CrawlResult[]>);
  }

  /**
   * Group results by category
   */
  private groupByCategory(results: CrawlResult[]): Record<string, CrawlResult[]> {
    return results.reduce((groups, result) => {
      if (result.metadata) {
        const category = result.metadata.category || 'uncategorized';
        if (!groups[category]) {
          groups[category] = [];
        }
        groups[category].push(result);
      }
      return groups;
    }, {} as Record<string, CrawlResult[]>);
  }

  /**
   * Get output directory
   */
  getOutputDir(): string {
    return this.outputDir;
  }

  /**
   * Clean output directory
   */
  async cleanOutputDir(): Promise<void> {
    try {
      await fs.emptyDir(this.outputDir);
      this.logger.info(`🧹 Cleaned output directory: ${this.outputDir}`);
    } catch (error) {
      this.logger.warn(`Failed to clean output directory: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
