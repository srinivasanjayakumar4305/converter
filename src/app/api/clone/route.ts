// Clone API Route - Handles website scraping requests
import { NextRequest, NextResponse } from 'next/server';
import { scrapeWebsite, ScrapedPage } from '@/lib/scraper';
import { convertToElementor, exportElementorJson, generateWPMeta } from '@/lib/converter';

// Store for job status (in production, use a database)
const jobs: Map<string, {
    status: 'pending' | 'scraping' | 'converting' | 'complete' | 'error';
    progress: number;
    message: string;
    result?: any;
    error?: string;
}> = new Map();

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { url, jobId } = body;

        if (!url) {
            return NextResponse.json({ error: 'URL is required' }, { status: 400 });
        }

        // Validate URL
        try {
            new URL(url);
        } catch {
            return NextResponse.json({ error: 'Invalid URL format' }, { status: 400 });
        }

        // Create job ID
        const id = jobId || `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

        // Initialize job
        jobs.set(id, {
            status: 'pending',
            progress: 0,
            message: 'Starting clone process...'
        });

        // Run scraping in background
        (async () => {
            try {
                // Update status to scraping
                jobs.set(id, {
                    status: 'scraping',
                    progress: 10,
                    message: 'Scraping website...'
                });

                // Scrape the website
                const scrapedPage = await scrapeWebsite(url, (message, progress) => {
                    const current = jobs.get(id);
                    if (current) {
                        jobs.set(id, {
                            ...current,
                            message,
                            progress: Math.min(progress * 0.7, 70) // Scraping is 70% of process
                        });
                    }
                });

                // Update status to converting
                jobs.set(id, {
                    status: 'converting',
                    progress: 75,
                    message: 'Preparing content for AI...'
                });

                // === DEBUGGING: Log scraped page summary ===
                console.log('\n========== SCRAPING DEBUG ==========');
                console.log(`Page Title: ${scrapedPage.title}`);
                console.log(`URL: ${scrapedPage.url}`);
                console.log(`Total top-level elements: ${scrapedPage.elements.length}`);
                console.log(`Screenshot captured: ${scrapedPage.screenshot ? 'Yes (' + Math.round(scrapedPage.screenshot.length / 1024) + 'KB)' : 'No'}`);
                console.log(`Page height: ${scrapedPage.pageHeight}px`);

                // Collect ALL elements including containers/sections for debugging
                function collectAllElements(elements: any[], depth: number = 0): any[] {
                    const collected: any[] = [];
                    for (const el of elements) {
                        // Include ALL elements that have bounding box (visible elements)
                        if (el.boundingBox && el.boundingBox.width > 5 && el.boundingBox.height > 5) {
                            // Skip containers but collect their content
                            if (el.elementType !== 'container' && el.elementType !== 'section' && el.elementType !== 'unknown') {
                                collected.push({
                                    id: el.id,
                                    type: el.elementType,
                                    tagName: el.tagName,
                                    text: el.textContent?.substring(0, 200) || '',
                                    html: el.innerHTML?.substring(0, 500) || '',
                                    src: el.attributes?.src || el.attributes?.['data-src'] || el.attributes?.['data-lazy-src'],
                                    href: el.attributes?.href,
                                    x: el.boundingBox.x,
                                    y: el.boundingBox.y,
                                    width: el.boundingBox.width,
                                    height: el.boundingBox.height,
                                    styles: el.styles || {},
                                    depth
                                });
                            }
                        }
                        if (el.children && el.children.length > 0) {
                            collected.push(...collectAllElements(el.children, depth + 1));
                        }
                    }
                    return collected;
                }

                const allContent = collectAllElements(scrapedPage.elements);

                // === DEBUGGING: Log collection summary ===
                console.log('\n========== COLLECTION DEBUG ==========');
                console.log(`Total collected elements: ${allContent.length}`);

                // Count by type
                const typeCount: Record<string, number> = {};
                for (const el of allContent) {
                    typeCount[el.type] = (typeCount[el.type] || 0) + 1;
                }
                console.log('Elements by type:', typeCount);

                // DEBUG: Show all images found
                const images = allContent.filter(el => el.type === 'image');
                console.log(`\nIMAGES FOUND (${images.length}):`);
                images.forEach((img, i) => {
                    console.log(`  ${i}: src="${img.src?.substring(0, 80) || 'MISSING'}" @ y=${Math.round(img.y)}`);
                });

                // Log first 10 elements as sample
                console.log('\nFirst 10 elements sample:');
                allContent.slice(0, 10).forEach((el, i) => {
                    console.log(`  ${i}: [${el.type}] y=${el.y} "${el.text?.substring(0, 50) || el.src?.substring(0, 50) || '(no content)'}"`);
                });
                console.log('======================================\n');

                // AI-powered LAYOUT analysis only (not full generation)
                // AI tells us section/column structure, rule-based converter creates all widgets
                let aiAnalysis = null;

                if (scrapedPage.screenshot && process.env.OPENAI_API_KEY) {
                    try {
                        jobs.set(id, {
                            status: 'converting',
                            progress: 80,
                            message: 'AI analyzing page layout...'
                        });

                        const { analyzeLayoutWithVision } = await import('@/lib/ai');

                        // Use AI ONLY for layout structure analysis
                        aiAnalysis = await analyzeLayoutWithVision(scrapedPage.screenshot);
                        console.log(`AI layout analysis: ${aiAnalysis.totalSections} sections, complexity: ${aiAnalysis.complexity}`);
                    } catch (error: any) {
                        console.error('AI layout analysis failed:', error.message);
                    }
                }

                jobs.set(id, {
                    status: 'converting',
                    progress: 90,
                    message: 'Converting to Elementor with Vision AI + Geometry...'
                });

                // Flatten all elements for analysis
                function flattenElements(elements: any[]): any[] {
                    const flat: any[] = [];
                    for (const el of elements) {
                        flat.push(el);
                        if (el.children) {
                            flat.push(...flattenElements(el.children));
                        }
                    }
                    return flat;
                }

                const flatElements = flattenElements(scrapedPage.elements);
                console.log(`Flattened ${flatElements.length} total elements`);

                let sections: any[] = [];

                // HYBRID APPROACH:
                // 1. Geometry analyzer creates ALL widgets from Puppeteer-scraped content
                // 2. Claude ONLY provides layout hints (section boundaries, column structure)
                // 3. Combine: place scraped widgets into Claude's layout structure

                console.log('\n=== HYBRID APPROACH ===');
                console.log('Step 1: Creating widgets from scraped content (Puppeteer)...');

                const { analyzeGeometry, geometryToElementor } = await import('@/lib/analyzer/geometry');
                const geometryLayout = analyzeGeometry(
                    flatElements,
                    scrapedPage.viewport?.width || 1920,
                    scrapedPage.pageHeight || 5000
                );

                // Use geometry to create all widgets (this is reliable!)
                if (geometryLayout.rows.length > 0) {
                    sections = geometryToElementor(geometryLayout);
                    console.log(`Geometry created ${sections.length} sections with all content`);
                }

                // Step 2: Use Claude to analyze screenshot for precise alignment
                if (scrapedPage.screenshot && process.env.ANTHROPIC_API_KEY) {
                    try {
                        console.log('Step 2: Claude analyzing screenshot for alignment...');
                        const { claudeLayoutAlignment } = await import('@/lib/ai');

                        // Prepare element positions for Claude
                        const elementPositions = allContent.map(el => ({
                            type: el.type,
                            x: el.x,
                            y: el.y,
                            width: el.width,
                            height: el.height
                        }));

                        // Get alignment hints from Claude
                        const alignmentData = await claudeLayoutAlignment(
                            scrapedPage.screenshot,
                            elementPositions
                        );

                        if (alignmentData && alignmentData.sections?.length > 0) {
                            console.log(`Claude provided alignment for ${alignmentData.sections.length} sections`);

                            // Apply alignment settings to geometry-created sections
                            sections = sections.map((section: any, i: number) => {
                                const hint = alignmentData.sections[i];
                                if (!hint) return section;

                                // Apply alignment to section settings
                                section.settings = {
                                    ...section.settings,
                                    content_width: { size: alignmentData.globalSettings?.maxWidth || 1200, unit: 'px' },
                                    padding: {
                                        top: hint.padding?.top?.toString() || '20',
                                        right: hint.padding?.right?.toString() || '20',
                                        bottom: hint.padding?.bottom?.toString() || '20',
                                        left: hint.padding?.left?.toString() || '20',
                                        unit: 'px'
                                    }
                                };

                                // Apply column widths
                                if (section.elements && hint.columnWidths?.length > 0) {
                                    section.elements.forEach((col: any, j: number) => {
                                        if (hint.columnWidths[j]) {
                                            col.settings._column_size = hint.columnWidths[j];
                                            col.settings.align = hint.horizontalAlign || 'left';
                                            col.settings.content_position = hint.verticalAlign || 'top';
                                        }
                                    });
                                }

                                return section;
                            });

                            console.log('Claude alignment applied to all sections');
                        }
                    } catch (error: any) {
                        console.log('Claude alignment skipped:', error.message);
                    }
                }

                // Fallback: Rule-based converter
                if (sections.length === 0) {
                    console.log('Geometry empty, using rule-based converter');
                    const elementorData = convertToElementor(scrapedPage, aiAnalysis);
                    sections = elementorData.content;
                }

                console.log(`=== HYBRID COMPLETE: ${sections.length} sections ===\n`);

                const elementorData = {
                    version: '0.4',
                    title: scrapedPage.title,
                    type: 'page' as const,
                    content: sections
                };
                const elementorJson = exportElementorJson(elementorData);

                // === DEBUGGING: Log output summary ===
                console.log('\n========== OUTPUT DEBUG ==========');
                const outputData = JSON.parse(elementorJson);
                let outputSections = 0;
                let outputWidgets = 0;
                let outputImages = 0;
                let outputHeadings = 0;
                let outputText = 0;

                function countWidgets(elements: any[]) {
                    for (const el of elements) {
                        if (el.elType === 'section') outputSections++;
                        if (el.elType === 'widget') {
                            outputWidgets++;
                            if (el.widgetType === 'image') outputImages++;
                            if (el.widgetType === 'heading') outputHeadings++;
                            if (el.widgetType === 'text-editor') outputText++;
                        }
                        if (el.elements) countWidgets(el.elements);
                    }
                }
                countWidgets(outputData.content || []);

                console.log(`Input: ${allContent.length} scraped elements`);
                console.log(`Output: ${outputSections} sections, ${outputWidgets} widgets`);
                console.log(`  - Images: ${outputImages}`);
                console.log(`  - Headings: ${outputHeadings}`);
                console.log(`  - Text: ${outputText}`);
                console.log(`Input images: ${typeCount['image'] || 0}`);
                console.log(`Input headings: ${typeCount['heading'] || 0}`);
                console.log(`Input text: ${typeCount['text'] || 0}`);
                console.log('==================================\n');

                const wpMeta = generateWPMeta(elementorData);

                // Complete
                jobs.set(id, {
                    status: 'complete',
                    progress: 100,
                    message: 'Clone complete!',
                    result: {
                        scrapedPage: { ...scrapedPage, screenshot: undefined },
                        elementorData,
                        elementorJson,
                        wpMeta,
                        aiAnalysis,
                        contentCount: allContent.length,
                        outputStats: { sections: outputSections, widgets: outputWidgets }
                    }
                });

            } catch (error: any) {
                jobs.set(id, {
                    status: 'error',
                    progress: 0,
                    message: 'Clone failed',
                    error: error.message || 'Unknown error occurred'
                });
            }
        })();

        return NextResponse.json({
            success: true,
            jobId: id,
            message: 'Clone job started'
        });

    } catch (error: any) {
        return NextResponse.json({
            error: error.message || 'Failed to start clone'
        }, { status: 500 });
    }
}

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const jobId = searchParams.get('jobId');

    if (!jobId) {
        return NextResponse.json({ error: 'Job ID is required' }, { status: 400 });
    }

    const job = jobs.get(jobId);

    if (!job) {
        return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    return NextResponse.json(job);
}
