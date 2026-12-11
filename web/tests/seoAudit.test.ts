import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const WEB_ROOT = path.resolve(import.meta.dirname, '..');
const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');

describe('SEO, Structured Data, Open Graph, and Indexing Audit', () => {
  const indexHtml = fs.readFileSync(path.join(WEB_ROOT, 'index.html'), 'utf-8');

  it('includes complete Open Graph, Twitter Card, and canonical tags with an existing OG image', () => {
    expect(indexHtml).toContain('<link rel="canonical" href="https://johnbendfeldt.com/" />');
    expect(indexHtml).toContain('<meta property="og:title"');
    expect(indexHtml).toContain('<meta property="og:description"');
    expect(indexHtml).toContain('<meta property="og:image" content="https://johnbendfeldt.com/og-image.png" />');
    expect(indexHtml).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(indexHtml).toContain('<meta name="twitter:image" content="https://johnbendfeldt.com/og-image.png" />');

    const ogImagePath = path.join(WEB_ROOT, 'public', 'og-image.png');
    expect(fs.existsSync(ogImagePath)).toBe(true);
    expect(fs.statSync(ogImagePath).size).toBeGreaterThan(1000);
  });

  it('contains valid Person and ProfilePage JSON-LD structured data', () => {
    const ldMatch = indexHtml.match(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i);
    expect(ldMatch).not.toBeNull();

    const parsed = JSON.parse(ldMatch![1]);
    expect(parsed['@context']).toBe('https://schema.org');
    expect(Array.isArray(parsed['@graph'])).toBe(true);

    const types = parsed['@graph'].map((node: { '@type': string }) => node['@type']);
    expect(types).toContain('Person');
    expect(types).toContain('ProfilePage');
    expect(types).toContain('WebSite');
  });

  it('places crawlable fallback content inside #root with no duplicate <noscript> block', () => {
    expect(indexHtml).not.toMatch(/<noscript>/i);
    expect(indexHtml).toMatch(/<div id="root">[\s\S]*<h1>John F\. Bendfeldt — Senior Software Engineer<\/h1>[\s\S]*<\/div>/i);
  });

  it('serves clean robots.txt and canonical-only sitemap.xml', () => {
    const robots = fs.readFileSync(path.join(WEB_ROOT, 'public', 'robots.txt'), 'utf-8');
    expect(robots).toContain('Allow: /');
    expect(robots).toContain('Sitemap: https://johnbendfeldt.com/sitemap.xml');

    const sitemap = fs.readFileSync(path.join(WEB_ROOT, 'public', 'sitemap.xml'), 'utf-8');
    const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual(['https://johnbendfeldt.com/']);
  });

  it('sets X-Robots-Tag noindex headers on utility/legal/sandbox routes in Netlify configs', () => {
    for (const configPath of [
      path.join(REPO_ROOT, 'netlify.toml'),
      path.join(WEB_ROOT, 'netlify.toml'),
    ]) {
      const content = fs.readFileSync(configPath, 'utf-8');
      expect(content).toContain('for = "/privacy"');
      expect(content).toContain('for = "/terms"');
      expect(content).toContain('for = "/profile/*"');
      expect(content).toContain('X-Robots-Tag = "noindex, follow"');
      expect(content).toContain('from = "/tos"');
    }
  });
});
