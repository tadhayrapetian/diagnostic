// Vite plugin: a tiny local endpoint that forwards one observation to the Claude API.
// The API key is read from .env by the Node dev server only and never reaches the browser bundle.
import type { Plugin, Connect } from 'vite';
import { loadEnv } from 'vite';
import Anthropic from '@anthropic-ai/sdk';

interface ObserveRequest {
  cue: string;
  topic: string;
  quote: string;
  metrics: string;
  lang: 'en' | 'ru';
  frame?: string; // base64 JPEG without prefix
}

const SYSTEM = `You write captions for a behavioural-observation tool that annotates interview video.
You describe visible and audible behaviour only.
Hard rules:
- Never say or imply that the person is lying, telling the truth, deceiving, honest or dishonest. Never mention lie detection. Never give any honesty or credibility score.
- Speak only about deviation from this person's own baseline and what is visible.
- Use cautious wording: "may indicate", "is often associated with", "possibly emphasis".
- Do not identify the person, guess their name, age, ethnicity or health.
- title: 2-4 words. description: one or two short sentences about what is visible. possible_meaning: one short neutral sentence with several possible readings.`;

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    description: { type: 'string' },
    possible_meaning: { type: 'string' },
  },
  required: ['title', 'description', 'possible_meaning'],
  additionalProperties: false,
} as const;

function readBody(req: Connect.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 6_000_000) reject(new Error('payload too large'));
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

export function claudePlugin(): Plugin {
  let apiKey = '';
  let client: Anthropic | null = null;

  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    if (!req.url?.startsWith('/api/')) return next();
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/status') {
      res.end(JSON.stringify({ claude: Boolean(apiKey) }));
      return;
    }
    if (req.url !== '/api/observe' || req.method !== 'POST') return next();
    if (!client) {
      res.statusCode = 503;
      res.end(JSON.stringify({ error: 'ANTHROPIC_API_KEY is not set' }));
      return;
    }
    try {
      const body = JSON.parse(await readBody(req)) as ObserveRequest;
      const content: Anthropic.Beta.BetaContentBlockParam[] = [];
      if (body.frame) {
        content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: body.frame } });
      }
      content.push({
        type: 'text',
        text: [
          `Interview topic: ${body.topic || 'not given'}`,
          `Detected cue (deviation from personal baseline): ${body.cue}`,
          `Measurements: ${body.metrics}`,
          `Speech at this moment: "${body.quote || '(no speech)'}"`,
          `Write the answer in ${body.lang === 'ru' ? 'Russian' : 'English'}.`,
        ].join('\n'),
      });
      const response = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 2000,
        system: SYSTEM,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages: [{ role: 'user', content }],
      });
      if (response.stop_reason === 'refusal') {
        res.statusCode = 422;
        res.end(JSON.stringify({ error: 'refusal' }));
        return;
      }
      let text = '';
      for (const block of response.content) if (block.type === 'text') text += block.text;
      const parsed = JSON.parse(text);
      res.end(JSON.stringify(parsed));
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) res.statusCode = 401;
      else if (err instanceof Anthropic.RateLimitError) res.statusCode = 429;
      else if (err instanceof Anthropic.APIError) res.statusCode = err.status ?? 502;
      else res.statusCode = 500;
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
    }
  };

  return {
    name: 'interview-scope-claude',
    configResolved(config) {
      const env = loadEnv(config.mode, config.root, '');
      apiKey = env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY || '';
      client = apiKey ? new Anthropic({ apiKey }) : null;
      config.logger.info(
        apiKey
          ? '  [interview-scope] ANTHROPIC_API_KEY found: observation texts via Claude API'
          : '  [interview-scope] no ANTHROPIC_API_KEY: observation texts from src/cues.ts templates',
      );
    },
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}
