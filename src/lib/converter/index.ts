// Elementor Conversion Engine - Transforms scraped data to Elementor JSON format
// Uses position-based layout grouping for accurate visual reproduction
import { ScrapedElement, ScrapedPage, ScrapedAsset } from '../scraper';

// Elementor Widget Types
type ElementorWidgetType =
    | 'heading'
    | 'text-editor'
    | 'image'
    | 'button'
    | 'icon'
    | 'video'
    | 'html'
    | 'spacer'
    | 'divider'
    | 'icon-list';

// Elementor Element Structure
interface ElementorElement {
    id: string;
    elType: 'section' | 'column' | 'widget';
    isInner?: boolean;
    widgetType?: ElementorWidgetType;
    settings: Record<string, any>;
    elements: ElementorElement[];
}

// Widget with position data for layout grouping
interface PositionedWidget {
    widget: ElementorElement;
    x: number;
    y: number;
    width: number;
    height: number;
    originalId: string;
}

// Elementor Page Data Structure
export interface ElementorPageData {
    version: string;
    title: string;
    type: 'page';
    content: ElementorElement[];
}

// Generate unique Elementor ID (7 characters, alphanumeric)
function generateElementorId(): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 7; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// Extract clean text content from HTML
function cleanTextContent(text: string | undefined): string {
    if (!text) return '';
    // Remove excessive whitespace and trim
    return text.replace(/\s+/g, ' ').trim();
}

// Check if content is meaningful (not just whitespace/HTML)
function hasMeaningfulContent(content: string | undefined): boolean {
    if (!content) return false;
    const cleaned = content.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    return cleaned.length > 0;
}

// Map scraped element type to Elementor widget
function mapToElementorWidget(element: ScrapedElement): ElementorWidgetType | null {
    switch (element.elementType) {
        case 'heading': return 'heading';
        case 'text': return 'text-editor';
        case 'image': return 'image';
        case 'button': return 'button';
        case 'link': return 'button'; // Links are converted to button widgets
        case 'icon': return 'icon';
        case 'video': return 'video';
        case 'list': return 'text-editor'; // Lists as HTML in text-editor
        case 'form': return 'html'; // Forms as HTML widgets
        case 'input': return 'html'; // Inputs as HTML widgets
        default: return null;
    }
}

// Convert CSS properties to Elementor settings
function convertStylesToElementor(styles: Record<string, string>): Record<string, any> {
    const settings: Record<string, any> = {};

    // Typography
    if (styles['font-family']) {
        settings.typography_typography = 'custom';
        settings.typography_font_family = styles['font-family'].split(',')[0].replace(/['"]/g, '').trim();
    }
    if (styles['font-size']) {
        const size = parseInt(styles['font-size']);
        if (size > 0) {
            settings.typography_font_size = { size, unit: 'px' };
        }
    }
    if (styles['font-weight']) {
        settings.typography_font_weight = styles['font-weight'];
    }
    if (styles['line-height']) {
        const lh = styles['line-height'];
        const size = parseFloat(lh);
        if (size > 0) {
            settings.typography_line_height = { size, unit: lh.includes('px') ? 'px' : 'em' };
        }
    }
    if (styles['text-align']) {
        settings.align = styles['text-align'];
    }
    if (styles['color'] && styles['color'] !== 'rgba(0, 0, 0, 0)') {
        settings.title_color = styles['color'];
        settings.text_color = styles['color'];
    }

    // Background
    if (styles['background-color'] && styles['background-color'] !== 'rgba(0, 0, 0, 0)' && styles['background-color'] !== 'transparent') {
        settings.background_background = 'classic';
        settings.background_color = styles['background-color'];
    }

    // Background image
    if (styles['background-image'] && styles['background-image'] !== 'none') {
        const urlMatch = styles['background-image'].match(/url\(['"]?([^'"]+)['"]?\)/);
        if (urlMatch) {
            settings.background_background = 'classic';
            settings.background_image = { url: urlMatch[1], id: '' };
        }
    }

    // Padding
    const paddingTop = parseInt(styles['padding-top'] || '0');
    const paddingRight = parseInt(styles['padding-right'] || '0');
    const paddingBottom = parseInt(styles['padding-bottom'] || '0');
    const paddingLeft = parseInt(styles['padding-left'] || '0');
    if (paddingTop > 0 || paddingRight > 0 || paddingBottom > 0 || paddingLeft > 0) {
        settings.padding = {
            top: String(paddingTop),
            right: String(paddingRight),
            bottom: String(paddingBottom),
            left: String(paddingLeft),
            unit: 'px',
            isLinked: false
        };
    }

    // Border radius
    if (styles['border-radius']) {
        const br = parseInt(styles['border-radius']);
        if (br > 0) {
            settings.border_radius = {
                top: String(br),
                right: String(br),
                bottom: String(br),
                left: String(br),
                unit: 'px',
                isLinked: true
            };
        }
    }

    return settings;
}

// Create a heading widget
function createHeadingWidget(element: ScrapedElement): ElementorElement | null {
    const text = cleanTextContent(element.textContent) || cleanTextContent(element.innerHTML?.replace(/<[^>]*>/g, ''));
    if (!text) return null;

    const tag = element.tagName.toLowerCase();
    const headingSize = tag.startsWith('h') ? tag : 'h2';

    return {
        id: generateElementorId(),
        elType: 'widget',
        widgetType: 'heading',
        settings: {
            title: text,
            header_size: headingSize,
            ...convertStylesToElementor(element.styles)
        },
        elements: []
    };
}

// Create a text widget
function createTextWidget(element: ScrapedElement): ElementorElement | null {
    // Use innerHTML for rich text, fallback to textContent
    let content = element.innerHTML || element.textContent || '';

    // If the content is just whitespace, skip
    if (!hasMeaningfulContent(content)) return null;

    // Clean up excessive whitespace in HTML
    content = content.replace(/\s+/g, ' ').trim();

    return {
        id: generateElementorId(),
        elType: 'widget',
        widgetType: 'text-editor',
        settings: {
            editor: content,
            ...convertStylesToElementor(element.styles)
        },
        elements: []
    };
}

// Create an image widget
function createImageWidget(element: ScrapedElement): ElementorElement | null {
    // Check ALL possible image source attributes
    let src = element.attributes.src
        || element.attributes['data-src']
        || element.attributes['data-lazy-src']
        || element.attributes['data-original']
        || element.attributes['data-srcset']?.split(' ')[0]  // First URL from srcset
        || '';

    // Check for background image in styles
    if (!src && element.styles['background-image']) {
        const bgMatch = element.styles['background-image'].match(/url\(['"]?([^'"]+)['"]?\)/);
        if (bgMatch) {
            src = bgMatch[1];
        }
    }

    if (!src) {
        console.log(`[Image] No src found for element: ${element.tagName}, attrs: ${Object.keys(element.attributes).join(', ')}`);
        return null;
    }

    const alt = element.attributes.alt || '';

    return {
        id: generateElementorId(),
        elType: 'widget',
        widgetType: 'image',
        settings: {
            image: { url: src, id: '', alt: alt },
            image_size: 'full',
            ...convertStylesToElementor(element.styles)
        },
        elements: []
    };
}

// Create a button widget
function createButtonWidget(element: ScrapedElement): ElementorElement | null {
    const href = element.attributes.href || '#';
    let text = cleanTextContent(element.textContent);

    // Skip empty buttons or buttons that are just images
    if (!text) {
        // Check if it has an image child - if so, skip (it'll be captured as image)
        if (element.innerHTML?.includes('<img')) return null;
        text = 'Click Here';
    }

    return {
        id: generateElementorId(),
        elType: 'widget',
        widgetType: 'button',
        settings: {
            text: text,
            link: { url: href, is_external: href.startsWith('http') ? 'on' : '' },
            button_type: 'default',
            ...convertStylesToElementor(element.styles)
        },
        elements: []
    };
}

// Create an HTML widget (fallback)
function createHtmlWidget(element: ScrapedElement): ElementorElement | null {
    const content = element.innerHTML || '';
    if (!hasMeaningfulContent(content)) return null;

    return {
        id: generateElementorId(),
        elType: 'widget',
        widgetType: 'html',
        settings: {
            html: content
        },
        elements: []
    };
}

// Create a column with alignment settings
function createColumn(widgets: ElementorElement[], width: number = 100, alignment?: string): ElementorElement {
    const settings: Record<string, any> = {
        _column_size: width,
        _inline_size: width
    };

    // Vertical alignment
    settings.content_position = 'top';

    // Horizontal alignment for content inside column
    if (alignment) {
        settings.align = alignment;
    }

    return {
        id: generateElementorId(),
        elType: 'column',
        settings,
        elements: widgets
    };
}

// Create a section with proper layout settings
function createSection(columns: ElementorElement[], fullWidth: boolean = true, styles?: Record<string, string>): ElementorElement {
    // Determine structure code based on number of columns
    let structure = '10'; // Default single column
    if (columns.length === 2) structure = '20';
    else if (columns.length === 3) structure = '30';
    else if (columns.length === 4) structure = '40';
    else if (columns.length > 4) structure = '50';

    const settings: Record<string, any> = {
        layout: fullWidth ? 'full_width' : 'boxed',
        content_width: fullWidth ? 'full' : 'boxed',
        gap: 'no',
        gap_columns_custom: { size: 0, unit: 'px' },
        height: 'default',
        column_position: 'stretch',
        content_position: 'top',
        structure
    };

    // Use boxed layout for better content alignment
    if (!fullWidth) {
        settings.boxed_width = { size: 1200, unit: 'px' };
    }

    if (styles) {
        Object.assign(settings, convertStylesToElementor(styles));
    }

    return {
        id: generateElementorId(),
        elType: 'section',
        settings,
        elements: columns
    };
}

// Convert element to widget with position data
function convertElementToPositionedWidget(element: ScrapedElement): PositionedWidget | null {
    // Skip elements without bounding box or very small
    if (!element.boundingBox) return null;
    if (element.boundingBox.width < 5 && element.boundingBox.height < 5) return null;

    // Skip hidden elements
    if (element.styles.display === 'none' || element.styles.visibility === 'hidden') return null;
    if (element.styles.opacity === '0') return null;

    const widgetType = mapToElementorWidget(element);
    let widget: ElementorElement | null = null;

    if (widgetType) {
        switch (widgetType) {
            case 'heading': widget = createHeadingWidget(element); break;
            case 'text-editor': widget = createTextWidget(element); break;
            case 'image': widget = createImageWidget(element); break;
            case 'button': widget = createButtonWidget(element); break;
            case 'icon': widget = createHtmlWidget(element); break;
            case 'video': widget = createHtmlWidget(element); break;
            default: widget = createHtmlWidget(element); break;
        }
    }

    if (!widget) return null;

    return {
        widget,
        x: element.boundingBox.x,
        y: element.boundingBox.y,
        width: element.boundingBox.width,
        height: element.boundingBox.height,
        originalId: element.id
    };
}

// Collect all leaf widgets from element tree (content nodes only)
function collectPositionedWidgets(element: ScrapedElement, collected: Set<string> = new Set()): PositionedWidget[] {
    const widgets: PositionedWidget[] = [];

    // Include ALL content element types
    const isContentElement = [
        'heading', 'text', 'image', 'button', 'link', 'icon', 'video', 'list', 'form', 'input'
    ].includes(element.elementType);

    if (isContentElement) {
        const positioned = convertElementToPositionedWidget(element);
        if (positioned && !collected.has(element.id)) {
            collected.add(element.id);
            widgets.push(positioned);
        }
    }

    // Process children
    if (element.children && element.children.length > 0) {
        for (const child of element.children) {
            widgets.push(...collectPositionedWidgets(child, collected));
        }
    }

    return widgets;
}

// Group widgets into visual rows based on Y position
function groupIntoRows(widgets: PositionedWidget[], threshold: number = 50): PositionedWidget[][] {
    if (widgets.length === 0) return [];

    // Sort by Y position
    const sorted = [...widgets].sort((a, b) => a.y - b.y);

    const rows: PositionedWidget[][] = [];
    let currentRow: PositionedWidget[] = [sorted[0]];
    let currentRowY = sorted[0].y;

    for (let i = 1; i < sorted.length; i++) {
        const widget = sorted[i];

        // If within threshold of current row's Y, add to current row
        if (Math.abs(widget.y - currentRowY) <= threshold) {
            currentRow.push(widget);
        } else {
            // Start a new row
            rows.push(currentRow);
            currentRow = [widget];
            currentRowY = widget.y;
        }
    }

    // Push the last row
    if (currentRow.length > 0) {
        rows.push(currentRow);
    }

    // Sort each row by X position
    for (const row of rows) {
        row.sort((a, b) => a.x - b.x);
    }

    return rows;
}

// Convert rows to sections with properly sized columns
function convertRowsToSections(rows: PositionedWidget[][], viewportWidth: number = 1920): ElementorElement[] {
    const sections: ElementorElement[] = [];

    for (const row of rows) {
        if (row.length === 0) continue;

        // Calculate the effective content area
        const leftMost = Math.min(...row.map(w => w.x));
        const rightMost = Math.max(...row.map(w => w.x + w.width));
        const rowWidth = rightMost - leftMost;

        // Determine alignment based on position
        const isCentered = leftMost > viewportWidth * 0.1 && (viewportWidth - rightMost) > viewportWidth * 0.1;
        const isLeftAligned = leftMost < viewportWidth * 0.1;

        if (row.length === 1) {
            // Single element row
            const item = row[0];
            let alignment = 'left';

            // Determine alignment based on element position relative to viewport
            if (item.x > viewportWidth * 0.4) {
                alignment = 'center';
            } else if (item.x > viewportWidth * 0.6) {
                alignment = 'right';
            }

            // Add alignment to widget settings
            if (item.widget.settings) {
                item.widget.settings.align = alignment;
            }

            const column = createColumn([item.widget], 100, alignment);
            const section = createSection([column], true);
            sections.push(section);
        } else {
            // Multi-element row - create columns based on relative positions
            const columns: ElementorElement[] = [];

            // Calculate column widths based on positions within the row
            for (let i = 0; i < row.length; i++) {
                const item = row[i];
                let colWidth: number;

                if (i === row.length - 1) {
                    // Last column gets remaining space
                    const usedWidth = columns.reduce((sum, col) => sum + (col.settings._column_size || 0), 0);
                    colWidth = Math.max(10, 100 - usedWidth);
                } else {
                    // Calculate width based on position gap to next element
                    const nextItem = row[i + 1];
                    const gapEnd = nextItem.x;
                    const itemEnd = item.x + item.width;
                    const effectiveWidth = gapEnd - item.x;
                    colWidth = Math.max(10, Math.min(90, Math.round((effectiveWidth / rowWidth) * 100)));
                }

                // Determine content alignment
                let alignment = 'left';
                const itemCenterX = item.x + item.width / 2;
                const rowCenterX = leftMost + rowWidth / 2;
                if (Math.abs(itemCenterX - rowCenterX) < rowWidth * 0.1) {
                    alignment = 'center';
                }

                const column = createColumn([item.widget], colWidth, alignment);
                columns.push(column);
            }

            const section = createSection(columns, true);
            sections.push(section);
        }
    }

    return sections;
}

// Main conversion function
// aiAnalysis is optional - if provided, uses AI-powered layout structure
export function convertToElementor(scrapedPage: ScrapedPage, aiAnalysis?: any): ElementorPageData {
    // Collect all positioned widgets
    let allPositioned: PositionedWidget[] = [];
    const collected = new Set<string>();

    for (const element of scrapedPage.elements) {
        const positioned = collectPositionedWidgets(element, collected);
        allPositioned.push(...positioned);
    }

    // Debug: Count collected widgets by type
    const widgetTypeCount: Record<string, number> = {};
    for (const pw of allPositioned) {
        const wt = pw.widget.widgetType || 'unknown';
        widgetTypeCount[wt] = (widgetTypeCount[wt] || 0) + 1;
    }
    console.log(`\n=== CONVERTER DEBUG ===`);
    console.log(`Collected ${allPositioned.length} positioned widgets`);
    console.log(`Widget types:`, widgetTypeCount);

    let sections: ElementorElement[];

    if (aiAnalysis && aiAnalysis.sections && aiAnalysis.sections.length > 0) {
        // Use AI-powered layout structure
        console.log(`Using AI layout with ${aiAnalysis.sections.length} sections`);
        sections = convertWithAILayout(allPositioned, aiAnalysis, scrapedPage.pageHeight || 5000);
    } else {
        // Fallback to position-based grouping
        const rows = groupIntoRows(allPositioned, 80);
        console.log(`No AI layout - grouped into ${rows.length} rows`);
        sections = convertRowsToSections(rows);
    }

    // Debug: Count widgets in final sections
    let finalWidgetCount = 0;
    function countFinalWidgets(elements: ElementorElement[]) {
        for (const el of elements) {
            if (el.elType === 'widget') finalWidgetCount++;
            if (el.elements) countFinalWidgets(el.elements);
        }
    }
    countFinalWidgets(sections);
    console.log(`Final output: ${sections.length} sections with ${finalWidgetCount} widgets`);
    console.log(`=== END CONVERTER DEBUG ===\n`);

    // If no sections, create a placeholder
    if (sections.length === 0) {
        const placeholderWidget: ElementorElement = {
            id: generateElementorId(),
            elType: 'widget',
            widgetType: 'text-editor',
            settings: {
                editor: '<p>No content could be extracted from the website. Please check the URL and try again.</p>'
            },
            elements: []
        };
        const column = createColumn([placeholderWidget]);
        const section = createSection([column]);
        sections = [section];
    }

    return {
        version: '0.4',
        title: scrapedPage.title,
        type: 'page',
        content: sections
    };
}

// Convert using AI layout analysis (uses pixel-based positions)
function convertWithAILayout(widgets: PositionedWidget[], aiAnalysis: any, pageHeight: number): ElementorElement[] {
    const sections: ElementorElement[] = [];
    console.log(`Converting with AI layout: ${aiAnalysis.sections?.length || 0} sections`);

    if (!aiAnalysis.sections || aiAnalysis.sections.length === 0) {
        console.log('No AI sections found, falling back to position-based');
        return [];
    }

    // Track which widgets have been placed
    const usedWidgets = new Set<string>();

    for (const aiSection of aiAnalysis.sections) {
        // Use pixel-based Y bounds directly from AI
        const sectionTopPx = aiSection.yStart ?? 0;
        const sectionBottomPx = aiSection.yEnd ?? pageHeight;

        console.log(`Processing section ${aiSection.id}: y=${sectionTopPx}-${sectionBottomPx}`);

        // Find widgets that belong to this section
        const sectionWidgets = widgets.filter(w => {
            const widgetCenterY = w.y + w.height / 2;
            return widgetCenterY >= sectionTopPx && widgetCenterY <= sectionBottomPx;
        });

        console.log(`  Found ${sectionWidgets.length} widgets in section`);

        if (sectionWidgets.length === 0) continue;

        // Mark widgets as used
        sectionWidgets.forEach(w => usedWidgets.add(w.originalId));

        // Create columns based on AI column structure
        const columns: ElementorElement[] = [];

        if (aiSection.columns && aiSection.columns.length > 1) {
            // Multi-column layout from AI - use xStart/xEnd for precise column bounds
            console.log(`  Multi-column layout: ${aiSection.columns.length} columns`);

            for (let i = 0; i < aiSection.columns.length; i++) {
                const aiCol = aiSection.columns[i];
                const colWidth = aiCol.widthPercent || Math.floor(100 / aiSection.columns.length);

                // Use pixel-based X bounds from AI
                const colStartX = aiCol.xStart ?? (i * 1920 / aiSection.columns.length);
                const colEndX = aiCol.xEnd ?? ((i + 1) * 1920 / aiSection.columns.length);

                const colWidgets = sectionWidgets
                    .filter(w => {
                        const widgetCenterX = w.x + w.width / 2;
                        return widgetCenterX >= colStartX && widgetCenterX <= colEndX;
                    })
                    .sort((a, b) => a.y - b.y)
                    .map(w => w.widget);

                console.log(`    Column ${i}: x=${colStartX}-${colEndX}, ${colWidgets.length} widgets`);

                if (colWidgets.length > 0) {
                    const alignment = aiCol.alignment || 'left';
                    columns.push(createColumn(colWidgets, colWidth, alignment));
                }
            }
        } else {
            // Single column - all widgets in one column
            const sortedWidgets = sectionWidgets
                .sort((a, b) => a.y - b.y)
                .map(w => w.widget);

            const alignment = aiSection.columns?.[0]?.alignment || 'center';
            columns.push(createColumn(sortedWidgets, 100, alignment));
            console.log(`  Single column: ${sortedWidgets.length} widgets`);
        }

        if (columns.length > 0) {
            const section = createSection(columns, aiSection.fullWidth !== false);
            sections.push(section);
        }
    }

    // CRITICAL: Add any widgets that weren't matched to AI sections
    const unusedWidgets = widgets.filter(w => !usedWidgets.has(w.originalId));

    if (unusedWidgets.length > 0) {
        console.log(`\n  !!! ${unusedWidgets.length} widgets were outside AI section ranges - adding to catch-all sections`);

        // Group unused widgets by their Y position (create rows)
        const sorted = [...unusedWidgets].sort((a, b) => a.y - b.y);

        let currentRow: PositionedWidget[] = [];
        let lastY = -1000;

        for (const widget of sorted) {
            if (widget.y - lastY > 100 && currentRow.length > 0) {
                // New section for this row
                const rowWidgets = currentRow.sort((a, b) => a.y - b.y).map(w => w.widget);
                const column = createColumn(rowWidgets, 100, 'left');
                const section = createSection([column], true);
                sections.push(section);
                console.log(`  Added catch-all section with ${rowWidgets.length} widgets at y~${Math.round(currentRow[0].y)}`);
                currentRow = [];
            }
            currentRow.push(widget);
            lastY = widget.y;
        }

        // Don't forget the last row
        if (currentRow.length > 0) {
            const rowWidgets = currentRow.sort((a, b) => a.y - b.y).map(w => w.widget);
            const column = createColumn(rowWidgets, 100, 'left');
            const section = createSection([column], true);
            sections.push(section);
            console.log(`  Added catch-all section with ${rowWidgets.length} widgets at y~${Math.round(currentRow[0].y)}`);
        }
    }

    console.log(`AI layout produced ${sections.length} Elementor sections`);
    return sections;
}

// Export as JSON string for Elementor TEMPLATE IMPORT
export function exportElementorJson(pageData: ElementorPageData): string {
    const templateData = {
        content: pageData.content,
        page_settings: [],
        version: "0.4",
        title: pageData.title || "Imported Template",
        type: "page"
    };
    return JSON.stringify(templateData, null, 2);
}

// Export for direct copy/paste into Elementor editor
export function exportElementorClipboardJson(pageData: ElementorPageData): string {
    return JSON.stringify(pageData.content, null, 2);
}

// Export full page data with all metadata
export function exportElementorPageJson(pageData: ElementorPageData): string {
    return JSON.stringify(pageData, null, 2);
}

// Generate WordPress meta format for direct database insertion
export function generateWPMeta(pageData: ElementorPageData): Record<string, any> {
    return {
        _elementor_version: '3.18.0',
        _elementor_edit_mode: 'builder',
        _elementor_template_type: 'page',
        _elementor_data: JSON.stringify(pageData.content),
        _elementor_page_settings: {
            layout: 'full-width',
            hide_title: 'yes'
        }
    };
}
