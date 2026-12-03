import { getFeedData } from '../lib/feedService.js';

export default async function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const forceRefresh = url.searchParams.get('refresh') === '1';
  const demoEvent = url.searchParams.get('demoEvent') === '1';

  try {
    const data = await getFeedData({ forceRefresh, demoEvent });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Cache-Control',
      demoEvent || forceRefresh
        ? 'no-store'
        : 'public, s-maxage=300, stale-while-revalidate=600',
    );
    res.statusCode = 200;
    res.end(JSON.stringify(data));
  } catch (err) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.statusCode = 500;
    res.end(JSON.stringify({ error: err?.message || 'Failed to load feed' }));
  }
}
