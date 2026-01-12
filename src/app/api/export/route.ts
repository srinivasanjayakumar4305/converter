// Export API Route - Download Elementor JSON
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { elementorJson, filename } = body;

        if (!elementorJson) {
            return NextResponse.json({ error: 'No data to export' }, { status: 400 });
        }

        // Return the JSON as a downloadable file
        const response = new NextResponse(elementorJson, {
            status: 200,
            headers: {
                'Content-Type': 'application/json',
                'Content-Disposition': `attachment; filename="${filename || 'elementor-export'}.json"`
            }
        });

        return response;

    } catch (error: any) {
        return NextResponse.json({
            error: error.message || 'Export failed'
        }, { status: 500 });
    }
}
