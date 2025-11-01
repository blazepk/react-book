import { ConfigValidator } from '../config/config-validator.js';
import { CrawlerError, CrawlerErrorType } from '../types/index.js';

describe('ConfigValidator', () => {
  let validator: ConfigValidator;

  beforeEach(() => {
    validator = new ConfigValidator();
  });

  describe('validate', () => {
    it('should validate a correct configuration', () => {
      const config = {
        paths: [
          'https://example.com',
          'https://jser.dev/2023-07-11-overall-of-react-internals'
        ]
      };

      const result = validator.validate(config);
      expect(result).toEqual(config);
    });

    it('should reject configuration with no paths', () => {
      const config = { paths: [] };

      expect(() => validator.validate(config)).toThrow(CrawlerError);
    });

    it('should reject configuration with invalid URLs', () => {
      const config = { paths: ['not-a-url'] };

      expect(() => validator.validate(config)).toThrow(CrawlerError);
    });

    it('should reject configuration with duplicate URLs', () => {
      const config = {
        paths: [
          'https://example.com',
          'https://example.com'
        ]
      };

      expect(() => validator.validate(config)).toThrow(CrawlerError);
    });

    it('should reject non-HTTP/HTTPS URLs', () => {
      const config = { paths: ['ftp://example.com'] };

      expect(() => validator.validate(config)).toThrow(CrawlerError);
    });

    it('should reject null or undefined config', () => {
      expect(() => validator.validate(null)).toThrow(CrawlerError);
      expect(() => validator.validate(undefined)).toThrow(CrawlerError);
    });
  });

  describe('validateUrl', () => {
    it('should validate correct URLs', () => {
      expect(validator.validateUrl('https://example.com')).toBe(true);
      expect(validator.validateUrl('http://example.com')).toBe(true);
    });

    it('should reject invalid URLs', () => {
      expect(validator.validateUrl('not-a-url')).toBe(false);
      expect(validator.validateUrl('ftp://example.com')).toBe(false);
    });
  });

  describe('getExampleConfig', () => {
    it('should return a valid example configuration', () => {
      const example = validator.getExampleConfig();
      expect(example).toHaveProperty('paths');
      expect(Array.isArray(example.paths)).toBe(true);
      expect(example.paths.length).toBeGreaterThan(0);
    });
  });

  describe('generateTemplate', () => {
    it('should generate a valid JSON template', () => {
      const template = validator.generateTemplate();
      expect(() => JSON.parse(template)).not.toThrow();
      
      const parsed = JSON.parse(template);
      expect(parsed).toHaveProperty('paths');
    });
  });
});
