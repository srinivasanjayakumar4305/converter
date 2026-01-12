// Geometry Analyzer - Uses rendered element positions for layout detection
// Source of truth: Bounding boxes and pixel positions, NOT HTML structure

export interface Bounds {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface Spacing {
    top: number;
    right: number;
    bottom: number;
    left: number;
}

export interface GeometryElement {
    id: string;
    type: string;
    tagName: string;
    bounds: Bounds;
    content: {
        text?: string;
        src?: string;
        href?: string;
        html?: string;
    };
    styles: Record<string, string>;
    spacing: Spacing;              // Measured gaps to adjacent elements
    computedParentId: string | null;  // From geometry containment
    rowIndex: number;              // Computed from Y position
    columnIndex: number;           // Computed from X position within row
    originalId: string;            // Original scraped element ID
}

export interface LayoutRow {
    rowIndex: number;
    yStart: number;
    yEnd: number;
    elements: GeometryElement[];
    columns: LayoutColumn[];
}

export interface LayoutColumn {
    columnIndex: number;
    xStart: number;
    xEnd: number;
    widthPercent: number;
    elements: GeometryElement[];
    alignment: 'left' | 'center' | 'right';
}

export interface GeometryLayout {
    viewportWidth: number;
    pageHeight: number;
    rows: LayoutRow[];
    elementCount: number;
    columnCount: number;
}

// Constants for layout detection
const ROW_THRESHOLD = 20;      // Elements within 20px Y are same row (reduced for better row separation)
const MIN_COL_GAP = 20;        // Minimum gap to consider separate columns (reduced for better column detection)
const CONTAINMENT_THRESHOLD = 0.85; // 85% overlap = contained

// Generate stable ID from content + position
function generateStableId(element: any): string {
    const content = element.textContent || element.src || element.tagName;
    const position = `${Math.round(element.bounds.x)}_${Math.round(element.bounds.y)}`;
    // Simple hash based on content and position
    const str = `${content}_${position}`;
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return `geo_${Math.abs(hash).toString(36).substring(0, 8)}`;
}

// Check if element A is geometrically contained within element B
function isContainedIn(a: Bounds, b: Bounds): boolean {
    const aRight = a.x + a.width;
    const aBottom = a.y + a.height;
    const bRight = b.x + b.width;
    const bBottom = b.y + b.height;

    // Calculate overlap area
    const overlapX = Math.max(0, Math.min(aRight, bRight) - Math.max(a.x, b.x));
    const overlapY = Math.max(0, Math.min(aBottom, bBottom) - Math.max(a.y, b.y));
    const overlapArea = overlapX * overlapY;

    const aArea = a.width * a.height;
    if (aArea === 0) return false;

    const overlapRatio = overlapArea / aArea;
    return overlapRatio >= CONTAINMENT_THRESHOLD;
}

// Measure spacing to nearest element in each direction
function measureSpacing(element: Bounds, allElements: Bounds[]): Spacing {
    let top = Infinity, right = Infinity, bottom = Infinity, left = Infinity;

    for (const other of allElements) {
        if (other === element) continue;

        const elRight = element.x + element.width;
        const elBottom = element.y + element.height;
        const otherRight = other.x + other.width;
        const otherBottom = other.y + other.height;

        // Check if horizontally overlapping (for top/bottom spacing)
        const hOverlap = !(elRight < other.x || element.x > otherRight);

        // Check if vertically overlapping (for left/right spacing)
        const vOverlap = !(elBottom < other.y || element.y > otherBottom);

        if (hOverlap) {
            // Check top
            if (other.y + other.height <= element.y) {
                const gap = element.y - (other.y + other.height);
                top = Math.min(top, gap);
            }
            // Check bottom
            if (other.y >= elBottom) {
                const gap = other.y - elBottom;
                bottom = Math.min(bottom, gap);
            }
        }

        if (vOverlap) {
            // Check left
            if (otherRight <= element.x) {
                const gap = element.x - otherRight;
                left = Math.min(left, gap);
            }
            // Check right
            if (other.x >= elRight) {
                const gap = other.x - elRight;
                right = Math.min(right, gap);
            }
        }
    }

    return {
        top: top === Infinity ? 0 : Math.round(top),
        right: right === Infinity ? 0 : Math.round(right),
        bottom: bottom === Infinity ? 0 : Math.round(bottom),
        left: left === Infinity ? 0 : Math.round(left)
    };
}

// Detect rows from Y positions
function detectRows(elements: GeometryElement[], threshold: number = ROW_THRESHOLD): LayoutRow[] {
    if (elements.length === 0) return [];

    // Sort by Y position
    const sorted = [...elements].sort((a, b) => a.bounds.y - b.bounds.y);

    const rows: LayoutRow[] = [];
    let currentRow: GeometryElement[] = [];
    let rowYStart = sorted[0].bounds.y;
    let rowYEnd = sorted[0].bounds.y + sorted[0].bounds.height;

    for (const element of sorted) {
        const elTop = element.bounds.y;
        const elBottom = elTop + element.bounds.height;

        // Check if element overlaps with current row OR is within threshold
        if (currentRow.length === 0 || elTop <= rowYEnd + threshold) {
            // Add to current row
            currentRow.push(element);
            rowYEnd = Math.max(rowYEnd, elBottom);
        } else {
            // Start new row
            rows.push({
                rowIndex: rows.length,
                yStart: rowYStart,
                yEnd: rowYEnd,
                elements: currentRow,
                columns: []
            });
            currentRow = [element];
            rowYStart = elTop;
            rowYEnd = elBottom;
        }
    }

    // Don't forget last row
    if (currentRow.length > 0) {
        rows.push({
            rowIndex: rows.length,
            yStart: rowYStart,
            yEnd: rowYEnd,
            elements: currentRow,
            columns: []
        });
    }

    // Assign row indices to elements
    for (const row of rows) {
        for (const el of row.elements) {
            el.rowIndex = row.rowIndex;
        }
    }

    return rows;
}

// Detect columns within a row
function detectColumnsInRow(row: LayoutRow, viewportWidth: number): LayoutColumn[] {
    if (row.elements.length === 0) return [];
    if (row.elements.length === 1) {
        const el = row.elements[0];
        el.columnIndex = 0;
        return [{
            columnIndex: 0,
            xStart: el.bounds.x,
            xEnd: el.bounds.x + el.bounds.width,
            widthPercent: 100,
            elements: [el],
            alignment: detectAlignment(el, viewportWidth)
        }];
    }

    // Sort by X position
    const sorted = [...row.elements].sort((a, b) => a.bounds.x - b.bounds.x);

    // Detect distinct columns by looking for significant X gaps
    const columns: LayoutColumn[] = [];
    let currentColumn: GeometryElement[] = [];
    let colXStart = sorted[0].bounds.x;
    let colXEnd = sorted[0].bounds.x + sorted[0].bounds.width;

    for (const element of sorted) {
        const elLeft = element.bounds.x;
        const elRight = elLeft + element.bounds.width;

        // Check X gap to determine if new column
        const gap = elLeft - colXEnd;

        if (currentColumn.length === 0 || gap < MIN_COL_GAP) {
            // Same column
            currentColumn.push(element);
            colXEnd = Math.max(colXEnd, elRight);
        } else {
            // New column
            columns.push({
                columnIndex: columns.length,
                xStart: colXStart,
                xEnd: colXEnd,
                widthPercent: 0, // Calculate later
                elements: currentColumn,
                alignment: 'left'
            });
            currentColumn = [element];
            colXStart = elLeft;
            colXEnd = elRight;
        }
    }

    // Don't forget last column
    if (currentColumn.length > 0) {
        columns.push({
            columnIndex: columns.length,
            xStart: colXStart,
            xEnd: colXEnd,
            widthPercent: 0,
            elements: currentColumn,
            alignment: 'left'
        });
    }

    // Calculate width percentages and alignment
    // Calculate total row width for accurate percentages
    const rowStartX = Math.min(...columns.map(c => c.xStart));
    const rowEndX = Math.max(...columns.map(c => c.xEnd));
    const totalRowWidth = rowEndX - rowStartX;

    for (const col of columns) {
        // Use actual measured width instead of forced equal distribution
        const actualWidth = col.xEnd - col.xStart;
        col.widthPercent = Math.round((actualWidth / totalRowWidth) * 100);

        // Ensure minimum width and total doesn't exceed 100
        col.widthPercent = Math.max(10, Math.min(90, col.widthPercent));

        // Sort elements within column by Y position
        col.elements.sort((a, b) => a.bounds.y - b.bounds.y);

        // Assign column index and detect alignment based on column width, not viewport
        for (const el of col.elements) {
            el.columnIndex = col.columnIndex;
        }
        col.alignment = detectAlignment(col.elements[0], actualWidth);
    }

    // Normalize widths to total 100%
    const totalWidth = columns.reduce((sum, col) => sum + col.widthPercent, 0);
    if (totalWidth > 0) {
        columns.forEach(col => {
            col.widthPercent = Math.round((col.widthPercent / totalWidth) * 100);
        });
    }

    return columns;
}

// Detect element alignment based on position within container
function detectAlignment(element: GeometryElement, containerWidth: number): 'left' | 'center' | 'right' {
    // Calculate element's center relative to its container
    const elWidth = element.bounds.width;
    const availableSpace = containerWidth - elWidth;

    // If element takes up most of the container (>80%), it's effectively full-width
    if (elWidth > containerWidth * 0.8) {
        return 'center';
    }

    // Check position within container using percentage of available space
    const leftSpace = element.bounds.x % containerWidth; // Position within container
    const rightSpace = containerWidth - (leftSpace + elWidth);

    const spaceDiff = Math.abs(leftSpace - rightSpace);
    const threshold = containerWidth * 0.15; // 15% threshold for center detection

    // If left and right space are roughly equal, it's centered
    if (spaceDiff < threshold) {
        return 'center';
    }

    // Otherwise, check which side has more space
    return leftSpace < rightSpace ? 'left' : 'right';
}

// Main function: Analyze layout from scraped elements
export function analyzeGeometry(
    elements: Array<{
        id: string;
        elementType: string;
        tagName: string;
        textContent?: string;
        attributes: Record<string, string>;
        styles: Record<string, string>;
        boundingBox: { x: number; y: number; width: number; height: number } | null;
    }>,
    viewportWidth: number = 1920,
    pageHeight: number = 5000
): GeometryLayout {
    console.log(`\n=== GEOMETRY ANALYSIS ===`);
    console.log(`Analyzing ${elements.length} elements`);

    // Convert to GeometryElements (only visible elements with bounding boxes)
    const geoElements: GeometryElement[] = [];
    const bounds = elements
        .filter(e => e.boundingBox && e.boundingBox.width > 5 && e.boundingBox.height > 5)
        .map(e => e.boundingBox!);

    for (const el of elements) {
        if (!el.boundingBox || el.boundingBox.width < 5 || el.boundingBox.height < 5) continue;
        if (['container', 'section', 'unknown'].includes(el.elementType)) continue;

        const geoEl: GeometryElement = {
            id: generateStableId({
                textContent: el.textContent,
                src: el.attributes?.src,
                tagName: el.tagName,
                bounds: el.boundingBox
            }),
            type: el.elementType,
            tagName: el.tagName,
            bounds: {
                x: el.boundingBox.x,
                y: el.boundingBox.y,
                width: el.boundingBox.width,
                height: el.boundingBox.height
            },
            content: {
                text: el.textContent,
                src: el.attributes?.src || el.attributes?.['data-src'],
                href: el.attributes?.href
            },
            styles: el.styles,
            spacing: measureSpacing(el.boundingBox, bounds),
            computedParentId: null,
            rowIndex: -1,
            columnIndex: -1,
            originalId: el.id
        };
        geoElements.push(geoEl);
    }

    console.log(`Filtered to ${geoElements.length} content elements`);

    // Detect rows
    const rows = detectRows(geoElements);
    console.log(`Detected ${rows.length} rows`);

    // Detect columns within each row
    let totalColumns = 0;
    for (const row of rows) {
        row.columns = detectColumnsInRow(row, viewportWidth);
        totalColumns += row.columns.length;
        if (row.columns.length > 1) {
            console.log(`  Row ${row.rowIndex}: ${row.columns.length} columns (y=${Math.round(row.yStart)}-${Math.round(row.yEnd)})`);
        }
    }

    console.log(`Total: ${rows.length} rows, ${totalColumns} columns, ${geoElements.length} elements`);
    console.log(`=== END GEOMETRY ANALYSIS ===\n`);

    return {
        viewportWidth,
        pageHeight,
        rows,
        elementCount: geoElements.length,
        columnCount: totalColumns
    };
}

// Convert GeometryLayout to Elementor sections
export function geometryToElementor(layout: GeometryLayout): any[] {
    const sections: any[] = [];

    for (const row of layout.rows) {
        if (row.elements.length === 0) continue;

        const columns: any[] = [];

        // Create columns
        for (const col of row.columns) {
            if (col.elements.length === 0) continue;

            const widgets = col.elements.map(el => createWidgetFromGeometry(el));

            columns.push({
                id: generateShortId(),
                elType: 'column',
                settings: {
                    _column_size: col.widthPercent,
                    align: col.alignment
                },
                elements: widgets
            });
        }

        if (columns.length > 0) {
            sections.push({
                id: generateShortId(),
                elType: 'section',
                settings: {
                    layout: 'full_width',
                    gap: 'no',
                    content_position: 'middle'
                },
                elements: columns
            });
        }
    }

    return sections;
}

// Generate short unique ID for Elementor
function generateShortId(): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 7; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// Create Elementor widget from GeometryElement
function createWidgetFromGeometry(el: GeometryElement): any {
    const baseSettings: any = {};

    // Convert spacing to Elementor margin
    if (el.spacing.top > 0) baseSettings.margin = { top: el.spacing.top.toString(), unit: 'px' };
    if (el.spacing.bottom > 0) baseSettings.margin = { ...baseSettings.margin, bottom: el.spacing.bottom.toString() };

    switch (el.type) {
        case 'heading':
            return {
                id: generateShortId(),
                elType: 'widget',
                widgetType: 'heading',
                settings: {
                    title: el.content.text || '',
                    header_size: el.tagName.toLowerCase() || 'h2',
                    align: 'left',
                    ...baseSettings
                },
                elements: []
            };

        case 'text':
            return {
                id: generateShortId(),
                elType: 'widget',
                widgetType: 'text-editor',
                settings: {
                    editor: el.content.text || el.content.html || '',
                    ...baseSettings
                },
                elements: []
            };

        case 'image':
            return {
                id: generateShortId(),
                elType: 'widget',
                widgetType: 'image',
                settings: {
                    image: { url: el.content.src || '', id: '', alt: '' },
                    image_size: 'full',
                    ...baseSettings
                },
                elements: []
            };

        case 'button':
        case 'link':
            return {
                id: generateShortId(),
                elType: 'widget',
                widgetType: 'button',
                settings: {
                    text: el.content.text || 'Click Here',
                    link: { url: el.content.href || '#' },
                    ...baseSettings
                },
                elements: []
            };

        default:
            return {
                id: generateShortId(),
                elType: 'widget',
                widgetType: 'html',
                settings: {
                    html: el.content.html || el.content.text || '',
                    ...baseSettings
                },
                elements: []
            };
    }
}
