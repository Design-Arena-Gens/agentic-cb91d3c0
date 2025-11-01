import { searchDuckDuckGo, enrichWebsitesWithEmails } from '../../../lib/scrape';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const { query, limit = 5 } = await request.json();
    if (!query || typeof query !== 'string') {
      return new Response('Missing query', { status: 400 });
    }
    const capped = Math.min(Math.max(Number(limit) || 5, 1), 15);

    const results = await searchDuckDuckGo(query, capped);
    const leads = await enrichWebsitesWithEmails(results, { maxPerSitePages: 3, concurrency: 5, timeoutMs: 12000 });

    return Response.json({ leads });
  } catch (err) {
    console.error('API error', err);
    return new Response('Internal error', { status: 500 });
  }
}
