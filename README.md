# Playwright Crawler

A powerful CLI tool for web crawling and content extraction using Playwright. Extract content from websites, convert to Markdown, and organize files by domain and category.

## Features

- 🚀 **Fast & Reliable**: Built with Playwright for robust web crawling
- 📝 **Markdown Conversion**: Converts HTML content to clean Markdown format
- 🗂️ **Smart Organization**: Organizes content by domain and category
- 📄 **Topic Extraction**: Extracts individual topic content based on heading structure
- 🔗 **ID-based Mapping**: Uses HTML ID attributes to map topics to content sections
- 🔄 **Retry Logic**: Automatic retry with exponential backoff
- 📊 **Progress Tracking**: Real-time progress indicators and statistics
- 🛡️ **Error Handling**: Comprehensive error handling and logging
- ⚙️ **Configurable**: JSON-based configuration with validation
- 🎯 **Targeted Extraction**: Special handling for specific sites (e.g., jser.dev)

## Installation

### Prerequisites

- Node.js 16.0.0 or higher
- npm or yarn

### Setup

1. Clone or download this project
2. Install dependencies:

```bash
npm install
```

3. Install Playwright browsers:

```bash
npm run install-browsers
```

4. Build the project:

```bash
npm run build
```

## Usage

### Basic Usage

```bash
# Using npm script
npm run crawl <config-file-path>

# Using built executable
npm run start <config-file-path>

# Development mode
npm run dev <config-file-path>
```

### Command Line Options

```bash
playwright-crawler <config-file> [options]

Options:
  -o, --output-dir <dir>  Output directory for extracted content (default: "./content")
  -v, --verbose           Enable verbose logging
  --headless              Run browser in headless mode (default: true)
  --no-headless          Run browser in non-headless mode
  -h, --help             Display help for command
```

### Examples

```bash
# Basic crawling with default settings
npm run crawl crawl.json

# Custom output directory with verbose logging
npm run crawl sites.json --output-dir ./extracted --verbose

# Non-headless mode for debugging
npm run crawl crawl.json --no-headless --verbose
```

## Configuration

### Configuration File Format

Create a JSON file with the following structure:

```json
{
  "paths": [
    "https://example.com",
    "https://example.com/page1",
    "https://jser.dev/2023-07-11-overall-of-react-internals"
  ]
}
```

### Configuration Schema

- `paths` (required): Array of URLs to crawl
  - Must be valid HTTP/HTTPS URLs
  - Maximum 100 URLs per configuration
  - Duplicate URLs are not allowed

### Sample Configurations

#### Basic Example (`crawl.json`)
```json
{
  "paths": [
    "https://example.com",
    "https://jser.dev/2023-07-11-overall-of-react-internals"
  ]
}
```

#### Multiple Pages Example
```json
{
  "paths": [
    "https://docs.example.com/getting-started",
    "https://docs.example.com/api-reference",
    "https://docs.example.com/tutorials",
    "https://blog.example.com/latest-updates"
  ]
}
```

## Output Structure

The crawler organizes extracted content in the following structure:

```
content/
├── index.md                    # Master index file
├── domain1.com/
│   ├── category1/
│   │   ├── page-title.md       # Main extracted content
│   │   ├── page-title-topic1.content.md  # Individual topic content
│   │   └── page-title-topic2.content.md  # Individual topic content
│   └── category2/
│       └── another-page.md
└── domain2.com/
    └── uncategorized/
        └── page-title.md
```

### File Naming

- Files are named based on page titles, converted to URL-friendly slugs
- Special characters are removed or replaced with hyphens
- Maximum filename length is 50 characters
- Duplicate names get numeric suffixes (e.g., `page-title-2.md`)

### Metadata Headers

Each extracted file includes YAML frontmatter with metadata:

**Main Page Metadata:**
```yaml
---
title: "Page Title"
url: "https://example.com/page"
domain: "example.com"
extraction_date: "2023-07-11T10:30:00.000Z"
word_count: 1250
has_code_blocks: true
has_images: false
has_links: true
category: "documentation"
topics:
  - "Getting Started"
  - "Installation"
  - "Configuration"
---
```

**Topic Content File Metadata:**
```yaml
---
title: "Getting Started"
topic_id: "getting-started"
topic_anchor: "#getting-started"
parent_page_title: "Page Title"
parent_page_url: "https://example.com/page"
domain: "example.com"
extraction_date: "2023-07-11T10:30:00.000Z"
topic_word_count: 245
topic_position: 1
heading_level: 2
has_code_blocks: true
has_images: false
has_links: true
category: "documentation"
---
```

## Special Features

### jser.dev Integration

The crawler includes special handling for jser.dev articles:

- Targets specific div elements with class "inner" and attribute "data-astro-cid-obewoz47"
- Extracts navigation lists for topic categorization
- Preserves article structure and formatting

### Content Extraction

- **Main Content**: Automatically identifies main content areas using semantic selectors
- **Topic Extraction**: Identifies headings with ID attributes and extracts content sections
- **ID-based Mapping**: Maps topics to content between current and next heading of same/higher level
- **Individual Topic Files**: Creates separate `.content.md` files for each topic
- **Code Blocks**: Preserves code formatting with language detection
- **Links & Images**: Maintains links and image references
- **Navigation**: Extracts topic lists for categorization

### Topic Content Extraction

The crawler automatically identifies topics based on heading structure and creates individual content files:

1. **Heading Detection**: Finds all headings (h1-h6) with ID attributes
2. **Content Mapping**: Extracts content between current heading and next heading of same or higher level
3. **File Generation**: Creates `.content.md` files with naming convention: `page-title-topic-slug.content.md`
4. **Metadata**: Includes topic-specific metadata (position, heading level, word count, etc.)

**Example Topic File Structure:**
```
how-does-react-work-under-the-hood-the-overview-of-tips-on-learning-react-internals.content.md
how-does-react-work-under-the-hood-the-overview-of-grok-official-materials.content.md
how-does-react-work-under-the-hood-the-overview-of-follow-react-team.content.md
```

Each topic file includes:
- Complete topic content in Markdown format
- Navigation links back to parent page
- Topic-specific metadata (position, heading level, word count)
- Anchor link information for direct navigation

## Error Handling

### Retry Logic

- Maximum 3 attempts per URL
- Exponential backoff (1s, 2s, 4s delays)
- Different error types handled appropriately:
  - Network errors
  - Timeout errors
  - Browser crashes
  - HTTP errors (4xx/5xx)

### Logging

- Console output with colored status messages
- File logging to `crawler-error.log` and `crawler-combined.log`
- Verbose mode for detailed debugging
- Progress tracking with percentage completion

## Development

### Scripts

```bash
npm run build          # Compile TypeScript
npm run dev            # Run in development mode
npm run test           # Run unit tests
npm run test:watch     # Run tests in watch mode
npm run clean          # Clean build directory
```

### Project Structure

```
src/
├── cli/               # CLI interface
├── config/            # Configuration validation
├── crawler/           # Web crawling logic
├── extractor/         # Content extraction
├── output/            # File organization
├── types/             # TypeScript definitions
├── utils/             # Utilities (logging, etc.)
└── index.ts           # Main entry point
```

## Troubleshooting

### Common Issues

#### Browser Installation
```bash
# If browsers fail to install
npx playwright install
```

#### Permission Errors
```bash
# On macOS/Linux, ensure proper permissions
chmod +x dist/index.js
```

#### Memory Issues
```bash
# For large crawling jobs, increase Node.js memory
node --max-old-space-size=4096 dist/index.js config.json
```

### Debug Mode

Run with verbose logging and non-headless mode:

```bash
npm run crawl config.json --verbose --no-headless
```

### Log Files

Check log files for detailed error information:
- `crawler-error.log` - Error messages only
- `crawler-combined.log` - All log messages

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For issues and questions:
1. Check the troubleshooting section
2. Review log files for error details
3. Create an issue with reproduction steps
