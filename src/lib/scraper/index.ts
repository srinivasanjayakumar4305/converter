// Website Scraper - Uses Puppeteer to capture DOM and styles
import puppeteer, { Browser, Page } from 'puppeteer';
import { v4 as uuidv4 } from 'uuid';

export interface ScrapedElement {
  id: string;
  tagName: string;
  className: string;
  textContent: string;
  innerHTML: string;
  attributes: Record<string, string>;
  styles: Record<string, string>;
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  } | null;
  children: ScrapedElement[];
  parentId: string | null;
  elementType: 'section' | 'container' | 'heading' | 'text' | 'image' | 'button' | 'link' | 'list' | 'form' | 'input' | 'video' | 'icon' | 'unknown';
}

export interface ScrapedAsset {
  id: string;
  type: 'image' | 'font' | 'icon' | 'video';
  originalUrl: string;
  localPath?: string;
  base64?: string;
}

export interface ScrapedPage {
  id: string;
  url: string;
  title: string;
  viewport: { width: number; height: number };
  elements: ScrapedElement[];
  assets: ScrapedAsset[];
  globalStyles: string;
  fonts: string[];
  timestamp: string;
  screenshot?: string; // Base64 encoded screenshot for AI analysis
  pageHeight?: number; // Full page height
  imageMap?: Record<string, string>; // URL -> Base64 mapping for downloaded images
}

// Determine element type based on tag and attributes
function detectElementType(tagName: string, className: string, attributes: Record<string, string>): ScrapedElement['elementType'] {
  const tag = tagName.toLowerCase();
  const cls = className.toLowerCase();

  if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) return 'heading';
  if (tag === 'p' || tag === 'span') return 'text';
  if (tag === 'img') return 'image';
  if (tag === 'a') return 'link';
  if (tag === 'button' || (tag === 'a' && (cls.includes('btn') || cls.includes('button')))) return 'button';
  if (['ul', 'ol', 'li'].includes(tag)) return 'list';
  if (tag === 'form') return 'form';
  if (['input', 'textarea', 'select'].includes(tag)) return 'input';
  if (tag === 'video' || tag === 'iframe') return 'video';
  if (tag === 'svg' || tag === 'i' || cls.includes('icon')) return 'icon';
  if (tag === 'section' || tag === 'header' || tag === 'footer' || tag === 'main' || tag === 'article') return 'section';
  if (tag === 'div' || tag === 'nav') return 'container';

  return 'unknown';
}

export async function scrapeWebsite(url: string, onProgress?: (message: string, progress: number) => void): Promise<ScrapedPage> {
  const report = (msg: string, prog: number) => onProgress?.(msg, prog);

  report('Launching browser...', 5);

  const browser: Browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-web-security'],
  });

  try {
    const page: Page = await browser.newPage();

    // Set viewport
    await page.setViewport({ width: 1920, height: 1080 });

    report('Navigating to website...', 10);

    // Navigate to URL
    await page.goto(url, {
      waitUntil: 'networkidle2',
      timeout: 60000
    });

    report('Waiting for content to load...', 20);

    // Wait for dynamic content
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Capture full-page screenshot for AI analysis
    report('Capturing screenshot for AI analysis...', 25);
    let screenshotBase64 = '';
    let pageHeight = 1080;
    try {
      // Get full page height
      pageHeight = await page.evaluate(() => document.body.scrollHeight);

      // Capture full page screenshot
      const screenshotBuffer = await page.screenshot({
        fullPage: true,
        type: 'png'
      });
      screenshotBase64 = Buffer.from(screenshotBuffer).toString('base64');
      report('Screenshot captured!', 28);
    } catch (e) {
      console.error('Screenshot capture failed:', e);
    }

    // Get page title
    const title = await page.title();

    report('Extracting page structure...', 30);

    // Extract all elements with their computed styles
    const pageData = await page.evaluate(() => {
      const assets: { id: string; type: string; originalUrl: string }[] = [];
      const fonts: string[] = [];

      // Get all stylesheets as text
      let globalStyles = '';
      for (const sheet of document.styleSheets) {
        try {
          if (sheet.cssRules) {
            for (const rule of sheet.cssRules) {
              globalStyles += rule.cssText + '\n';
            }
          }
        } catch (e) {
          // Cross-origin stylesheets can't be accessed
        }
      }

      // Extract fonts
      const fontFaces = globalStyles.match(/@font-face\s*{[^}]+}/g) || [];
      fonts.push(...fontFaces);

      // Recursive function to extract element data
      function extractElement(el: Element, parentId: string | null, depth: number = 0): any {
        if (depth > 15) return null; // Limit depth to prevent stack overflow

        const id = `el_${Math.random().toString(36).substr(2, 9)}`;
        const tagName = el.tagName.toLowerCase();
        const className = el.className?.toString() || '';

        // Skip script, style, and hidden elements
        if (['script', 'style', 'noscript', 'meta', 'link', 'head'].includes(tagName)) {
          return null;
        }

        // Get computed styles
        const computedStyle = window.getComputedStyle(el);
        const styles: Record<string, string> = {};

        // Important CSS properties to capture
        const importantProps = [
          'display', 'position', 'top', 'left', 'right', 'bottom',
          'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
          'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
          'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
          'background', 'background-color', 'background-image', 'background-size', 'background-position',
          'color', 'font-family', 'font-size', 'font-weight', 'line-height', 'text-align', 'text-decoration',
          'border', 'border-radius', 'border-color', 'border-width', 'border-style',
          'box-shadow', 'opacity', 'overflow', 'z-index',
          'flex', 'flex-direction', 'justify-content', 'align-items', 'gap',
          'grid-template-columns', 'grid-template-rows', 'grid-gap',
          'transform', 'transition'
        ];

        for (const prop of importantProps) {
          const value = computedStyle.getPropertyValue(prop);
          if (value && value !== 'none' && value !== 'normal' && value !== 'auto' && value !== '0px') {
            styles[prop] = value;
          }
        }

        // Get bounding box
        const rect = el.getBoundingClientRect();
        const boundingBox = {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height
        };

        // Skip elements with no size (invisible)
        if (boundingBox.width === 0 && boundingBox.height === 0) {
          return null;
        }

        // Get attributes
        const attributes: Record<string, string> = {};
        for (const attr of el.attributes) {
          attributes[attr.name] = attr.value;
        }

        // Collect image assets
        if (tagName === 'img' && attributes.src) {
          assets.push({
            id: `asset_${Math.random().toString(36).substr(2, 9)}`,
            type: 'image',
            originalUrl: attributes.src
          });
        }

        // Check for background images
        const bgImage = computedStyle.getPropertyValue('background-image');
        if (bgImage && bgImage !== 'none') {
          const urlMatch = bgImage.match(/url\(['"]?([^'"]+)['"]?\)/);
          if (urlMatch) {
            assets.push({
              id: `asset_${Math.random().toString(36).substr(2, 9)}`,
              type: 'image',
              originalUrl: urlMatch[1]
            });
          }
        }

        // Get text content (only direct text, not from children)
        let textContent = '';
        for (const child of el.childNodes) {
          if (child.nodeType === Node.TEXT_NODE) {
            textContent += child.textContent?.trim() || '';
          }
        }

        // Process children
        const children: any[] = [];
        for (const child of el.children) {
          const childData = extractElement(child, id, depth + 1);
          if (childData) {
            children.push(childData);
          }
        }

        return {
          id,
          tagName,
          className,
          textContent,
          innerHTML: el.innerHTML,
          attributes,
          styles,
          boundingBox,
          children,
          parentId
        };
      }

      // Start extraction from body
      const bodyElement = extractElement(document.body, null, 0);

      return {
        elements: bodyElement ? [bodyElement] : [],
        assets,
        globalStyles,
        fonts
      };
    });

    report('Processing elements...', 60);

    // Add element types to all elements
    function addElementTypes(elements: any[]): ScrapedElement[] {
      return elements.map(el => ({
        ...el,
        elementType: detectElementType(el.tagName, el.className, el.attributes),
        children: el.children ? addElementTypes(el.children) : []
      }));
    }

    const typedElements = addElementTypes(pageData.elements);

    report('Downloading images...', 80);

    // Download images and convert to Base64
    async function downloadImage(imageUrl: string): Promise<string | null> {
      try {
        // Make URL absolute if needed
        let absoluteUrl = imageUrl;
        if (imageUrl.startsWith('//')) {
          absoluteUrl = 'https:' + imageUrl;
        } else if (imageUrl.startsWith('/')) {
          const baseUrl = new URL(url);
          absoluteUrl = baseUrl.origin + imageUrl;
        } else if (!imageUrl.startsWith('http')) {
          const baseUrl = new URL(url);
          absoluteUrl = new URL(imageUrl, baseUrl.href).href;
        }

        // Use page.evaluate to fetch the image (handles CORS)
        const base64 = await page.evaluate(async (imgUrl: string) => {
          try {
            const response = await fetch(imgUrl);
            if (!response.ok) return null;
            const blob = await response.blob();
            return new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result as string);
              reader.readAsDataURL(blob);
            });
          } catch (e) {
            return null;
          }
        }, absoluteUrl);

        return base64;
      } catch (e) {
        console.error(`Failed to download image: ${url}`, e);
        return null;
      }
    }

    // Convert assets and download images
    const typedAssets: ScrapedAsset[] = [];
    const imageMap = new Map<string, string>(); // URL -> Base64 mapping

    for (const asset of pageData.assets) {
      if (asset.type === 'image' && asset.originalUrl) {
        const base64 = await downloadImage(asset.originalUrl);
        const typedAsset: ScrapedAsset = {
          id: asset.id,
          type: 'image',
          originalUrl: asset.originalUrl,
          base64: base64 || undefined
        };
        typedAssets.push(typedAsset);

        if (base64) {
          imageMap.set(asset.originalUrl, base64);
          console.log(`Downloaded image: ${asset.originalUrl.substring(0, 60)}...`);
        }
      } else {
        typedAssets.push({
          ...asset,
          type: asset.type as ScrapedAsset['type']
        });
      }
    }

    console.log(`Downloaded ${imageMap.size} images as Base64`);

    report('Scraping complete!', 100);

    const result: ScrapedPage = {
      id: uuidv4(),
      url,
      title,
      viewport: { width: 1920, height: 1080 },
      elements: typedElements,
      assets: typedAssets,
      globalStyles: pageData.globalStyles,
      fonts: pageData.fonts,
      timestamp: new Date().toISOString(),
      screenshot: screenshotBase64,
      pageHeight,
      imageMap: Object.fromEntries(imageMap)
    };

    return result;

  } finally {
    await browser.close();
  }
}
