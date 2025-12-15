import { NextResponse } from 'next/server';

const BACKEND_URL =
  process.env.NEXT_PUBLIC_AVREN_BACKEND_URL || 'http://localhost:4000';
const API_KEY = process.env.AVREN_API_KEY || process.env.AVREN_API_KEY_DEV || '';

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(list) {
  return list[randomInt(0, list.length - 1)];
}

function buildDemoEvents(orgId, teamId) {
  const tools = [
    { tool: 'ChatGPT', domain: 'chat.openai.com' },
    { tool: 'Claude', domain: 'claude.ai' },
    { tool: 'Perplexity', domain: 'perplexity.ai' },
    { tool: 'Notion AI', domain: 'notion.so' },
  ];

  const workflows = [
    'Customer email drafting',
    'Internal updates and summaries',
    'Research and exploration',
    'Data analysis',
    'Coding and technical work',
  ];

  const risks = ['low', 'medium', 'high'];

  const now = Date.now();
  const events = [];

  const total = 80;

  for (let i = 0; i < total; i++) {
    const daysAgo = randomInt(0, 6);
    const minutesOffset = randomInt(0, 60 * 8); // inside an 8 hour window
    const ts = new Date(
      now - daysAgo * 24 * 60 * 60 * 1000 - minutesOffset * 60 * 1000,
    );

    const { tool, domain } = pick(tools);
    const workflow = pick(workflows);

    const risk =
      Math.random() < 0.6 ? 'low' : Math.random() < 0.8 ? 'medium' : 'high';
    const isShadow = Math.random() < 0.15;

    events.push({
      orgId,
      teamId,
      userId: 'demo-user-' + randomInt(1, 4),
      tool,
      domain,
      workflow,
      risk,
      isShadow,
      timestamp: ts.toISOString(),
      meta: {
        seeded: true,
      },
    });
  }

  return events;
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    // ignore parse errors, we will fall back to defaults
  }

  const orgId = body.orgId || 'local-dev';
  const teamId = body.teamId || 'default';

  const events = buildDemoEvents(orgId, teamId);

  const headers = {
    'Content-Type': 'application/json',
  };
  if (API_KEY) {
    headers['x-avren-api-key'] = API_KEY;
  }

  const url = `${BACKEND_URL}/events/ingest`;

  try {
    const chunkSize = 20;

    for (let i = 0; i < events.length; i += chunkSize) {
      const slice = events.slice(i, i + chunkSize);
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(slice),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Backend returned ${res.status}: ${text}`);
      }
    }

    return NextResponse.json({
      ok: true,
      seeded: events.length,
      orgId,
      teamId,
    });
  } catch (err) {
    console.error('Demo seed failed', err);
    return new NextResponse(
      JSON.stringify({
        ok: false,
        error: err.message || 'Failed to seed demo data',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }
}
