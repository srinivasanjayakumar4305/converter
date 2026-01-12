// AI Service - Multi-provider Vision AI for layout analysis
// Supports: OpenAI GPT-4, Claude (Anthropic), Gemini (Google AI)
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';

// Initialize AI clients
const openai = process.env.OPENAI_API_KEY
    ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
    : null;

const anthropic = process.env.ANTHROPIC_API_KEY
    ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
    : null;

const googleAI = process.env.GEMINI_API_KEY
    ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
    : null;

// Layout section from AI analysis
export interface AILayoutSection {
    id: string;
    type: 'hero' | 'header' | 'footer' | 'content' | 'cta' | 'features' | 'testimonials' | 'gallery' | 'form' | 'contact' | 'other';
    yStart: number;      // Pixel position from top
    yEnd: number;        // Pixel position of section end
    fullWidth: boolean;
    backgroundColor?: string;
    hasBackgroundImage: boolean;
    columns: AILayoutColumn[];
}

export interface AILayoutColumn {
    widthPercent: number;       // 0-100
    xStart: number;             // Pixel from left
    xEnd: number;               // Pixel from right edge of column
    alignment: 'left' | 'center' | 'right';
    verticalAlignment: 'top' | 'middle' | 'bottom';
    contentBlocks: AIContentBlock[];
}

export interface AIContentBlock {
    type: 'heading' | 'subheading' | 'paragraph' | 'image' | 'button' | 'link' | 'icon' | 'video' | 'form' | 'list' | 'logo' | 'social-icons' | 'navigation';
    yPosition: number;       // Pixel from top of section
    xPosition: number;       // Pixel from left
    width: number;           // Approximate width in pixels
    height: number;          // Approximate height in pixels
    content?: string;        // Text content if visible
    style?: {
        fontSize?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
        fontWeight?: 'light' | 'normal' | 'medium' | 'semibold' | 'bold';
        textColor?: string;
        alignment?: 'left' | 'center' | 'right';
    };
}

export interface AILayoutAnalysis {
    pageTitle: string;
    viewportWidth: number;
    pageHeight: number;
    totalSections: number;
    sections: AILayoutSection[];
    colorScheme: {
        primary?: string;
        secondary?: string;
        accent?: string;
        background?: string;
        text?: string;
    };
    layoutType: 'single-column' | 'multi-column' | 'grid' | 'mixed';
    complexity: 'simple' | 'moderate' | 'complex';
}

// Enhanced Vision AI prompt for accurate layout analysis
const LAYOUT_ANALYSIS_PROMPT = `You are an expert web designer analyzing a website screenshot. Your task is to identify the EXACT visual layout structure with pixel-accurate positioning.

CRITICAL INSTRUCTIONS:
1. Analyze the screenshot from TOP to BOTTOM
2. Identify distinct SECTIONS (horizontal bands of content)
3. Within each section, identify COLUMNS (side-by-side content areas)
4. Within each column, identify CONTENT BLOCKS (individual elements)

FOR EACH SECTION, determine:
- yStart: pixel distance from top of page where section begins
- yEnd: pixel distance from top where section ends
- Number of columns (1, 2, 3, or more)
- Whether it's full-width or contained

FOR EACH COLUMN within a section:
- widthPercent: percentage width (e.g., 50 for half, 33 for third)
- xStart and xEnd: pixel positions
- Content alignment

FOR EACH CONTENT BLOCK:
- Type (heading, paragraph, image, button, etc.)
- Approximate position within section
- Visible text content

IMPORTANT LAYOUT RULES:
- If elements appear SIDE BY SIDE horizontally, they are in MULTIPLE COLUMNS
- If elements are stacked VERTICALLY, they are in the SAME COLUMN
- Hero sections often have 2 columns (text on left/right, image on other side)
- Navigation bars are usually single-column with horizontal items
- Footer sections often have 3-4 columns

Return ONLY valid JSON matching this structure:
{
    "pageTitle": "string",
    "viewportWidth": 1920,
    "pageHeight": number (estimate total page height),
    "totalSections": number,
    "sections": [
        {
            "id": "section_1",
            "type": "header|hero|content|features|cta|testimonials|gallery|contact|footer|other",
            "yStart": 0,
            "yEnd": 600,
            "fullWidth": true,
            "backgroundColor": "#hex or null",
            "hasBackgroundImage": false,
            "columns": [
                {
                    "widthPercent": 50,
                    "xStart": 0,
                    "xEnd": 960,
                    "alignment": "left",
                    "verticalAlignment": "middle",
                    "contentBlocks": [
                        {
                            "type": "heading",
                            "yPosition": 100,
                            "xPosition": 50,
                            "width": 400,
                            "height": 60,
                            "content": "Visible heading text",
                            "style": {
                                "fontSize": "3xl",
                                "fontWeight": "bold",
                                "alignment": "left"
                            }
                        }
                    ]
                }
            ]
        }
    ],
    "colorScheme": {
        "primary": "#hex",
        "secondary": "#hex",
        "background": "#hex",
        "text": "#hex"
    },
    "layoutType": "single-column|multi-column|grid|mixed",
    "complexity": "simple|moderate|complex"
}`;

// Analyze website layout using GPT-4 Vision
export async function analyzeLayoutWithVision(screenshotBase64: string): Promise<AILayoutAnalysis> {
    console.log('Starting AI layout analysis with GPT-4 Vision...');

    if (!openai) {
        console.log('OpenAI API not configured');
        return { pageTitle: '', viewportWidth: 1920, pageHeight: 5000, totalSections: 0, sections: [], colorScheme: { primary: '', secondary: '', background: '', text: '' }, layoutType: 'single-column', complexity: 'simple' };
    }

    try {
        const response = await openai.chat.completions.create({
            model: 'gpt-5.2',
            messages: [
                {
                    role: 'system',
                    content: LAYOUT_ANALYSIS_PROMPT
                },
                {
                    role: 'user',
                    content: [
                        {
                            type: 'text',
                            text: 'Analyze this website screenshot. Identify EVERY visual section from top to bottom. Pay special attention to multi-column layouts - if content appears side by side, it must be in separate columns. Return detailed JSON with pixel positions.'
                        },
                        {
                            type: 'image_url',
                            image_url: {
                                url: `data:image/png;base64,${screenshotBase64}`,
                                detail: 'high'
                            }
                        }
                    ]
                }
            ],
            max_tokens: 4096,
            temperature: 0.1  // Low temperature for more consistent output
        });

        const content = response.choices[0]?.message?.content || '';
        console.log('AI Response received, parsing JSON...');

        // Extract JSON from response (handle markdown code blocks)
        let jsonStr = content;
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (jsonMatch) {
            jsonStr = jsonMatch[1].trim();
        }

        // Clean up any trailing content after the JSON
        const lastBrace = jsonStr.lastIndexOf('}');
        if (lastBrace !== -1) {
            jsonStr = jsonStr.substring(0, lastBrace + 1);
        }

        const analysis = JSON.parse(jsonStr) as AILayoutAnalysis;
        console.log(`AI Analysis complete: ${analysis.totalSections} sections, layout type: ${analysis.layoutType}`);

        // Log section details for debugging
        for (const section of analysis.sections) {
            const colCount = section.columns?.length || 0;
            console.log(`  Section ${section.id} (${section.type}): ${colCount} columns, y=${section.yStart}-${section.yEnd}`);
        }

        return analysis;
    } catch (error: any) {
        console.error('AI layout analysis failed:', error.message);

        // Return a default analysis if AI fails
        return createFallbackAnalysis();
    }
}

// Content AI: Analyze and match scraped content to AI layout
export async function analyzeContentPlacement(
    screenshotBase64: string,
    scrapedContent: Array<{ type: string; text: string; x: number; y: number; width: number; height: number }>
): Promise<Map<string, { sectionId: string; columnIndex: number; order: number }>> {
    console.log('Running Content AI to match scraped elements to layout...');

    const placements = new Map<string, { sectionId: string; columnIndex: number; order: number }>();

    if (!openai) {
        console.log('OpenAI API not configured');
        return placements;
    }

    try {
        // Create a summary of scraped content for AI
        const contentSummary = scrapedContent.slice(0, 50).map((item, i) => ({
            id: `elem_${i}`,
            type: item.type,
            text: item.text?.substring(0, 100) || '',
            position: { x: item.x, y: item.y }
        }));

        const response = await openai.chat.completions.create({
            model: 'gpt-5.2',
            messages: [
                {
                    role: 'system',
                    content: `You are analyzing a website screenshot and matching scraped elements to visual positions.
                    
Given a list of scraped elements with their positions, determine:
1. Which visual section each element belongs to
2. Which column within that section
3. The vertical order within the column

Return JSON mapping element IDs to their placements:
{
    "placements": [
        { "elementId": "elem_0", "sectionIndex": 0, "columnIndex": 0, "order": 0 },
        ...
    ]
}`
                },
                {
                    role: 'user',
                    content: [
                        {
                            type: 'text',
                            text: `Match these scraped elements to their visual positions:\n${JSON.stringify(contentSummary, null, 2)}`
                        },
                        {
                            type: 'image_url',
                            image_url: {
                                url: `data:image/png;base64,${screenshotBase64}`,
                                detail: 'low'
                            }
                        }
                    ]
                }
            ],
            max_tokens: 2048,
            temperature: 0.1
        });

        const content = response.choices[0]?.message?.content || '';
        let jsonStr = content;
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (jsonMatch) {
            jsonStr = jsonMatch[1].trim();
        }

        const result = JSON.parse(jsonStr);

        if (result.placements) {
            for (const p of result.placements) {
                placements.set(p.elementId, {
                    sectionId: `section_${p.sectionIndex + 1}`,
                    columnIndex: p.columnIndex,
                    order: p.order
                });
            }
        }

        console.log(`Content AI matched ${placements.size} elements`);
    } catch (error: any) {
        console.error('Content AI analysis failed:', error.message);
    }

    return placements;
}

// Create fallback analysis when AI fails
function createFallbackAnalysis(): AILayoutAnalysis {
    return {
        pageTitle: 'Unknown',
        viewportWidth: 1920,
        pageHeight: 5000,
        totalSections: 1,
        sections: [
            {
                id: 'section_1',
                type: 'content',
                yStart: 0,
                yEnd: 5000,
                fullWidth: true,
                hasBackgroundImage: false,
                columns: [
                    {
                        widthPercent: 100,
                        xStart: 0,
                        xEnd: 1920,
                        alignment: 'left',
                        verticalAlignment: 'top',
                        contentBlocks: []
                    }
                ]
            }
        ],
        colorScheme: {},
        layoutType: 'single-column',
        complexity: 'simple'
    };
}

// Match widgets to AI sections based on Y position
export function matchWidgetsToSections(
    widgets: Array<{ x: number; y: number; width: number; height: number; widget: any }>,
    aiLayout: AILayoutAnalysis
): Map<string, Array<{ widget: any; columnIndex: number; order: number }>> {
    const sectionWidgets = new Map<string, Array<{ widget: any; columnIndex: number; order: number }>>();

    // Initialize empty arrays for each section
    for (const section of aiLayout.sections) {
        sectionWidgets.set(section.id, []);
    }

    // Match each widget to a section and column
    for (const w of widgets) {
        const widgetCenterY = w.y + w.height / 2;
        const widgetCenterX = w.x + w.width / 2;

        // Find which section this widget belongs to
        for (const section of aiLayout.sections) {
            if (widgetCenterY >= section.yStart && widgetCenterY <= section.yEnd) {
                // Found the section, now find the column
                let columnIndex = 0;

                if (section.columns && section.columns.length > 1) {
                    for (let i = 0; i < section.columns.length; i++) {
                        const col = section.columns[i];
                        if (widgetCenterX >= col.xStart && widgetCenterX <= col.xEnd) {
                            columnIndex = i;
                            break;
                        }
                    }
                }

                const arr = sectionWidgets.get(section.id) || [];
                arr.push({
                    widget: w.widget,
                    columnIndex,
                    order: w.y  // Use Y position for sorting
                });
                sectionWidgets.set(section.id, arr);
                break;
            }
        }
    }

    // Sort widgets within each section by order (Y position)
    for (const [sectionId, widgets] of sectionWidgets) {
        widgets.sort((a, b) => a.order - b.order);
    }

    return sectionWidgets;
}

// Generate unique 7-character Elementor ID
function generateId(): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 7; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// AI-Powered Elementor JSON Generator
// Uses GPT-4 to create complete Elementor JSON with proper parent-child relationships
export async function generateElementorWithAI(
    screenshotBase64: string,
    scrapedContent: Array<{
        id: string;
        type: string;
        text: string;
        html: string;
        src?: string;
        href?: string;
        x: number;
        y: number;
        width: number;
        height: number;
        styles: Record<string, string>;
    }>
): Promise<any[]> {
    console.log('Generating Elementor JSON with AI...');
    console.log(`Processing ${scrapedContent.length} scraped elements`);

    if (!openai) {
        console.log('OpenAI API not configured');
        return [];
    }

    // Prepare a summarized version of scraped content for AI
    const contentForAI = scrapedContent.slice(0, 100).map((item, index) => ({
        idx: index,
        type: item.type,
        text: item.text?.substring(0, 200) || '',
        src: item.src || null,
        href: item.href || null,
        x: Math.round(item.x),
        y: Math.round(item.y),
        w: Math.round(item.width),
        h: Math.round(item.height),
        color: item.styles?.color || null,
        bg: item.styles?.['background-color'] || null,
        fontSize: item.styles?.['font-size'] || null
    }));

    const prompt = `You are an expert Elementor developer. Analyze the website screenshot and scraped content, then generate complete Elementor JSON.

## SCRAPED CONTENT (indexed elements with positions):
${JSON.stringify(contentForAI, null, 1)}

## YOUR TASK:
Generate a complete Elementor page structure that accurately recreates this website layout.

## ELEMENTOR STRUCTURE RULES:
1. Root is an array of SECTIONS
2. Each SECTION contains COLUMNS
3. Each COLUMN contains WIDGETS
4. Every element needs a unique 7-character alphanumeric ID

## REQUIRED JSON FORMAT:
[
  {
    "id": "abc1234",
    "elType": "section",
    "settings": {
      "layout": "full_width",
      "gap": "no",
      "content_position": "middle",
      "background_background": "classic",
      "background_color": "#HEX"
    },
    "elements": [
      {
        "id": "def5678",
        "elType": "column",
        "settings": {
          "_column_size": 50,
          "align": "center"
        },
        "elements": [
          {
            "id": "ghi9012",
            "elType": "widget",
            "widgetType": "heading",
            "settings": {
              "title": "Actual text from scraped content",
              "header_size": "h1",
              "align": "center",
              "title_color": "#HEX"
            },
            "elements": []
          }
        ]
      }
    ]
  }
]

## WIDGET TYPES TO USE:
- "heading" for h1-h6 (settings: title, header_size, align, title_color)
- "text-editor" for paragraphs (settings: editor with HTML content)
- "image" for images (settings: image: {url: "src", alt: ""})
- "button" for buttons/links (settings: text, link: {url: "href"})

## INSTRUCTIONS:
1. Group elements by Y position into SECTIONS
2. If elements are side-by-side (similar Y, different X), put them in MULTIPLE COLUMNS
3. Use the actual text content from scraped elements
4. Use actual image src URLs from scraped elements
5. Apply colors from scraped styles
6. Generate unique IDs for every element

Return ONLY the valid JSON array, no explanations.`;

    try {
        const response = await openai.chat.completions.create({
            model: 'gpt-5.2',
            messages: [
                {
                    role: 'system',
                    content: 'You are an Elementor JSON generator. Return only valid JSON arrays that can be imported into Elementor. No markdown, no explanations, just the JSON array.'
                },
                {
                    role: 'user',
                    content: [
                        {
                            type: 'text',
                            text: prompt
                        },
                        {
                            type: 'image_url',
                            image_url: {
                                url: `data:image/png;base64,${screenshotBase64}`,
                                detail: 'high'
                            }
                        }
                    ]
                }
            ],
            max_tokens: 8192,
            temperature: 0.1
        });

        const content = response.choices[0]?.message?.content || '[]';
        console.log('AI generated Elementor JSON, parsing...');

        // Extract JSON from response
        let jsonStr = content.trim();

        // Handle markdown code blocks
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (jsonMatch) {
            jsonStr = jsonMatch[1].trim();
        }

        // Parse the JSON
        const elementorContent = JSON.parse(jsonStr);

        // Validate structure
        if (!Array.isArray(elementorContent)) {
            console.error('AI returned non-array structure');
            return [];
        }

        // Ensure all IDs are unique
        const usedIds = new Set<string>();
        function ensureUniqueIds(elements: any[]): any[] {
            return elements.map(el => {
                let id = el.id || generateId();
                while (usedIds.has(id)) {
                    id = generateId();
                }
                usedIds.add(id);

                return {
                    ...el,
                    id,
                    elements: el.elements ? ensureUniqueIds(el.elements) : []
                };
            });
        }

        const validatedContent = ensureUniqueIds(elementorContent);

        // Count elements for logging
        let sectionCount = 0;
        let widgetCount = 0;
        for (const section of validatedContent) {
            if (section.elType === 'section') sectionCount++;
            for (const col of section.elements || []) {
                for (const widget of col.elements || []) {
                    if (widget.elType === 'widget') widgetCount++;
                }
            }
        }

        console.log(`AI generated ${sectionCount} sections with ${widgetCount} widgets`);
        return validatedContent;

    } catch (error: any) {
        console.error('AI Elementor generation failed:', error.message);
        return [];
    }
}

// ENHANCED Vision AI - Combines screenshot + scraped content for accurate Elementor JSON
// Uses geometry data from scraper as GROUND TRUTH, AI provides layout understanding
export async function visionAIWithGeometry(
    screenshotBase64: string,
    scrapedContent: Array<{
        id: string;
        type: string;
        text?: string;
        src?: string;
        href?: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }>,
    viewportWidth: number = 1920
): Promise<any[]> {
    console.log('\n=== VISION AI WITH GEOMETRY ===');
    console.log(`Processing ${scrapedContent.length} elements with visual analysis`);

    // Prepare element summary for AI (with geometry data)
    const elementSummary = scrapedContent.slice(0, 80).map((el, i) => ({
        i,
        t: el.type,
        x: Math.round(el.x),
        y: Math.round(el.y),
        w: Math.round(el.width),
        h: Math.round(el.height),
        txt: el.text?.substring(0, 50) || null,
        src: el.src ? el.src.substring(0, 60) : null,
        href: el.href || null
    }));

    const prompt = `You are an Elementor page builder expert. I have a website screenshot AND the exact geometry data from scraping.

## SCRAPED ELEMENT COORDINATES (ground truth):
${JSON.stringify(elementSummary, null, 1)}

## YOUR TASK:
Using BOTH the screenshot (visual reference) AND the exact coordinates above:
1. Group elements into VISUAL ROWS (similar Y position = same row)
2. Detect COLUMNS within rows (different X positions = different columns)
3. Generate Elementor JSON structure

## ELEMENTOR FORMAT:
Each SECTION = a horizontal row of content (group by Y position)
Each COLUMN = side-by-side area within a section (group by X position)
Each WIDGET = individual content element

## REQUIRED OUTPUT - Valid Elementor JSON array:
[
  {
    "id": "sec001",
    "elType": "section",
    "settings": { "layout": "full_width" },
    "elements": [
      {
        "id": "col001",
        "elType": "column", 
        "settings": { "_column_size": 50 },
        "elements": [
          {
            "id": "wgt001",
            "elType": "widget",
            "widgetType": "heading|text-editor|image|button",
            "settings": { "title": "exact text from element", "align": "left" },
            "elements": []
          }
        ]
      }
    ]
  }
]

## RULES:
- Use 3-digit IDs: sec001, col001, wgt001 (increment for each)
- For headings: widgetType="heading", settings.title = element text
- For text/paragraph: widgetType="text-editor", settings.editor = element text
- For images: widgetType="image", settings.image.url = element src
- For buttons/links: widgetType="button", settings.text + settings.link.url

## CRITICAL:
- Include ALL ${scrapedContent.length} elements as widgets
- Group by Y position for sections (±50px = same section)
- Detect columns by X position gaps (100px+ gap = new column)
- Use EXACT content from the coordinates data above

Return ONLY the Elementor JSON array.`;

    if (!openai) {
        console.log('OpenAI API not configured for visionAIWithGeometry');
        return [];
    }

    try {
        const response = await openai.chat.completions.create({
            model: 'gpt-5.2',
            messages: [
                {
                    role: 'system',
                    content: 'You are an Elementor JSON generator. Output ONLY valid JSON arrays. No explanations, no markdown.'
                },
                {
                    role: 'user',
                    content: [
                        { type: 'text', text: prompt },
                        {
                            type: 'image_url',
                            image_url: {
                                url: `data:image/png;base64,${screenshotBase64}`,
                                detail: 'high'
                            }
                        }
                    ]
                }
            ],
            max_tokens: 8192,
            temperature: 0.1
        });

        const content = response.choices[0]?.message?.content || '[]';
        console.log('AI response received, parsing...');

        // Extract JSON
        let jsonStr = content.trim();
        const match = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (match) jsonStr = match[1].trim();

        const sections = JSON.parse(jsonStr);

        if (!Array.isArray(sections)) {
            console.error('AI returned non-array');
            return [];
        }

        // Count output
        let widgetCount = 0;
        for (const sec of sections) {
            for (const col of sec.elements || []) {
                widgetCount += (col.elements || []).length;
            }
        }

        console.log(`Vision AI produced ${sections.length} sections with ${widgetCount} widgets`);
        console.log('=== END VISION AI ===\n');

        return sections;

    } catch (error: any) {
        console.error('Vision AI with geometry failed:', error.message);
        return [];
    }
}

// CLAUDE Vision AI - Uses Anthropic Claude for layout analysis
export async function claudeVisionWithGeometry(
    screenshotBase64: string,
    scrapedContent: Array<{
        id: string;
        type: string;
        text?: string;
        src?: string;
        href?: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }>
): Promise<any[]> {
    if (!anthropic) {
        console.log('Claude API not configured');
        return [];
    }

    console.log('\n=== CLAUDE VISION AI ===');
    console.log(`Processing ${scrapedContent.length} elements`);

    const elementSummary = scrapedContent.slice(0, 80).map((el, i) => ({
        i, t: el.type, x: Math.round(el.x), y: Math.round(el.y),
        w: Math.round(el.width), h: Math.round(el.height),
        txt: el.text?.substring(0, 50) || null,
        src: el.src ? el.src.substring(0, 60) : null
    }));

    const prompt = `Analyze this website screenshot and the scraped element coordinates below.
Generate valid Elementor JSON that recreates this layout.

ELEMENT COORDINATES:
${JSON.stringify(elementSummary, null, 1)}

OUTPUT FORMAT - Valid JSON array:
[{"id":"sec001","elType":"section","settings":{"layout":"full_width"},"elements":[
  {"id":"col001","elType":"column","settings":{"_column_size":50},"elements":[
    {"id":"wgt001","elType":"widget","widgetType":"heading","settings":{"title":"text"},"elements":[]}
  ]}
]}]

RULES:
- Group by Y position for sections
- Split by X position for columns
- Use widgetType: heading, text-editor, image, button
- Include ALL elements as widgets

Return ONLY the JSON array.`;

    try {
        const response = await anthropic.messages.create({
            model: 'claude-sonnet-4-5',
            max_tokens: 8192,
            messages: [{
                role: 'user',
                content: [
                    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: screenshotBase64 } },
                    { type: 'text', text: prompt }
                ]
            }]
        });

        const content = response.content[0].type === 'text' ? response.content[0].text : '';
        let jsonStr = content.trim();
        const match = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (match) jsonStr = match[1].trim();

        const sections = JSON.parse(jsonStr);
        console.log(`Claude produced ${sections.length} sections`);
        console.log('=== END CLAUDE VISION ===\n');
        return sections;

    } catch (error: any) {
        console.error('Claude Vision failed:', error.message);
        return [];
    }
}

// CLAUDE LAYOUT ALIGNMENT - Uses Claude to analyze screenshot for precise alignment
// This function ONLY provides layout hints, not content (content comes from Puppeteer)
export async function claudeLayoutAlignment(
    screenshotBase64: string,
    scrapedElements: Array<{ type: string; x: number; y: number; width: number; height: number }>
): Promise<{
    sections: Array<{
        yStart: number;
        yEnd: number;
        columns: number;
        columnWidths: number[];
        horizontalAlign: 'left' | 'center' | 'right';
        verticalAlign: 'top' | 'middle' | 'bottom';
        padding: { top: number; right: number; bottom: number; left: number };
    }>;
    globalSettings: {
        maxWidth: number;
        containerPadding: number;
    };
} | null> {
    if (!anthropic) {
        console.log('Claude API not configured for alignment');
        return null;
    }

    console.log('\n=== CLAUDE LAYOUT ALIGNMENT ===');
    console.log(`Analyzing screenshot for precise alignment...`);

    // Create element position summary for Claude
    const elementSummary = scrapedElements.slice(0, 50).map((el, i) =>
        `${i}: ${el.type} at (${Math.round(el.x)}, ${Math.round(el.y)}) ${Math.round(el.width)}x${Math.round(el.height)}`
    ).join('\n');

    const prompt = `Analyze this website screenshot to determine PRECISE LAYOUT ALIGNMENT.

I have these elements at pixel positions:
${elementSummary}

## ANALYZE AND RETURN:
1. Section boundaries (y-start to y-end)
2. Column structure (1, 2, 3, or 4 columns per section)
3. Column widths as percentages [50,50] or [33,33,34] etc.
4. Alignment: horizontal (left/center/right) and vertical (top/middle/bottom)
5. Section padding in pixels

## OUTPUT FORMAT (JSON only):
{
  "sections": [
    {
      "yStart": 0,
      "yEnd": 100,
      "columns": 1,
      "columnWidths": [100],
      "horizontalAlign": "center",
      "verticalAlign": "middle",
      "padding": { "top": 20, "right": 40, "bottom": 20, "left": 40 }
    }
  ],
  "globalSettings": {
    "maxWidth": 1200,
    "containerPadding": 20
  }
}

Be PRECISE with pixel values. Return ONLY JSON.`;

    try {
        const response = await anthropic.messages.create({
            model: 'claude-sonnet-4-5',
            max_tokens: 4096,
            messages: [{
                role: 'user',
                content: [
                    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: screenshotBase64 } },
                    { type: 'text', text: prompt }
                ]
            }]
        });

        const content = response.content[0].type === 'text' ? response.content[0].text : '';
        let jsonStr = content.trim();
        const match = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (match) jsonStr = match[1].trim();

        const layoutData = JSON.parse(jsonStr);
        console.log(`Claude alignment: ${layoutData.sections?.length || 0} sections analyzed`);
        console.log('=== END CLAUDE ALIGNMENT ===\n');

        return layoutData;

    } catch (error: any) {
        console.error('Claude alignment analysis failed:', error.message);
        return null;
    }
}

// GEMINI Vision AI - Uses Google Gemini for layout analysis
export async function geminiVisionWithGeometry(
    screenshotBase64: string,
    scrapedContent: Array<{
        id: string;
        type: string;
        text?: string;
        src?: string;
        href?: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }>
): Promise<any[]> {
    if (!googleAI) {
        console.log('Gemini API not configured');
        return [];
    }

    console.log('\n=== GEMINI VISION AI ===');
    console.log(`Processing ${scrapedContent.length} elements`);

    const elementSummary = scrapedContent.slice(0, 80).map((el, i) => ({
        i, t: el.type, x: Math.round(el.x), y: Math.round(el.y),
        w: Math.round(el.width), h: Math.round(el.height),
        txt: el.text?.substring(0, 50) || null,
        src: el.src ? el.src.substring(0, 60) : null
    }));

    const prompt = `Analyze this website screenshot and generate Elementor JSON.

ELEMENT COORDINATES:
${JSON.stringify(elementSummary, null, 1)}

Return ONLY valid JSON array with this structure:
[{"id":"sec001","elType":"section","settings":{"layout":"full_width"},"elements":[
  {"id":"col001","elType":"column","settings":{"_column_size":50},"elements":[
    {"id":"wgt001","elType":"widget","widgetType":"heading","settings":{"title":"text"},"elements":[]}
  ]}
]}]`;

    try {
        const model = googleAI.getGenerativeModel({ model: 'gemini-1.5-pro' });

        const result = await model.generateContent([
            { inlineData: { mimeType: 'image/png', data: screenshotBase64 } },
            { text: prompt }
        ]);

        const content = result.response.text();
        let jsonStr = content.trim();
        const match = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (match) jsonStr = match[1].trim();

        const sections = JSON.parse(jsonStr);
        console.log(`Gemini produced ${sections.length} sections`);
        console.log('=== END GEMINI VISION ===\n');
        return sections;

    } catch (error: any) {
        console.error('Gemini Vision failed:', error.message);
        return [];
    }
}

// MULTI-PROVIDER Vision AI - Automatically selects best available provider
export async function multiVisionAI(
    screenshotBase64: string,
    scrapedContent: Array<{
        id: string;
        type: string;
        text?: string;
        src?: string;
        href?: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }>,
    preferredProvider?: 'openai' | 'claude' | 'gemini'
): Promise<any[]> {
    console.log('\n=== MULTI-PROVIDER VISION AI ===');

    // List available providers - CLAUDE FIRST (best for layout/alignment)
    const available: string[] = [];
    if (anthropic) available.push('claude');  // Claude first - best for layouts
    if (openai) available.push('openai');
    if (googleAI) available.push('gemini');

    console.log(`Available providers: ${available.join(', ') || 'none'}`);

    if (available.length === 0) {
        console.log('No AI providers configured');
        return [];
    }

    // Select provider (Claude is default/first choice)
    let provider = preferredProvider && available.includes(preferredProvider)
        ? preferredProvider
        : available[0];

    console.log(`Using provider: ${provider}`);

    let sections: any[] = [];

    switch (provider) {
        case 'openai':
            sections = await visionAIWithGeometry(screenshotBase64, scrapedContent);
            break;
        case 'claude':
            sections = await claudeVisionWithGeometry(screenshotBase64, scrapedContent);
            break;
        case 'gemini':
            sections = await geminiVisionWithGeometry(screenshotBase64, scrapedContent);
            break;
    }

    // If first provider fails, try others
    if (sections.length === 0) {
        for (const fallback of available) {
            if (fallback === provider) continue;
            console.log(`Trying fallback provider: ${fallback}`);

            switch (fallback) {
                case 'openai':
                    sections = await visionAIWithGeometry(screenshotBase64, scrapedContent);
                    break;
                case 'claude':
                    sections = await claudeVisionWithGeometry(screenshotBase64, scrapedContent);
                    break;
                case 'gemini':
                    sections = await geminiVisionWithGeometry(screenshotBase64, scrapedContent);
                    break;
            }

            if (sections.length > 0) break;
        }
    }

    console.log(`=== END MULTI-PROVIDER (${sections.length} sections) ===\n`);
    return sections;
}
