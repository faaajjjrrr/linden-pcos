import { LAB_MARKERS, LAB_MARKER_MAP } from '../constants/clinical';
import { getSupabaseClient, getSupabaseConfig } from '../sync/supabaseClient';
import { LabMarkerKey } from '../types/models';
import { getTodayIso } from './dates';
import { ParsedLabCandidate } from './labParser';

export type OcrProvider = 'edge_function' | 'gemini' | 'openai';

const ALLOWED_MARKERS = new Set<LabMarkerKey>(LAB_MARKERS.map((m) => m.key));

export function getEnvOcrConfig(): {
  provider: OcrProvider;
  apiKey: string;
} {
  if (getSupabaseConfig().configured) {
    return { provider: 'edge_function', apiKey: '' };
  }
  const providerRaw = (process.env.EXPO_PUBLIC_OCR_PROVIDER || 'gemini').toLowerCase();
  const provider: OcrProvider = providerRaw === 'openai' ? 'openai' : 'gemini';
  const apiKey =
    provider === 'openai'
      ? process.env.EXPO_PUBLIC_OPENAI_API_KEY || ''
      : process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';
  return { provider, apiKey };
}

const EXTRACTION_PROMPT = `Extract ONLY numeric lab results matching these exact marker keys from the provided lab report image or PDF:
${LAB_MARKERS.map((m) => `- ${m.key} (${m.label}, typical unit: ${m.defaultUnit})`).join('\n')}

Ignore patient name, DOB, address, clinic phone, or any PII.
Return STRICT JSON only (no markdown fences) with this exact shape:
{
  "panelDate": "YYYY-MM-DD or null",
  "results": [
    {
      "marker": "exact_marker_key",
      "value": 12.4,
      "unit": "µIU/mL",
      "refMin": 2,
      "refMax": 15
    }
  ]
}`;

function sanitizeOcrJson(
  rawText: string,
  fallbackDate: string,
): ParsedLabCandidate[] {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');

  const parsed = JSON.parse(cleaned) as {
    panelDate?: string | null;
    results?: {
      marker?: string;
      value?: number | string;
      unit?: string;
      refMin?: number | null;
      refMax?: number | null;
    }[];
  };

  const panelDate =
    parsed.panelDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.panelDate)
      ? parsed.panelDate
      : fallbackDate;

  const list = Array.isArray(parsed.results) ? parsed.results : [];
  const out: ParsedLabCandidate[] = [];
  const seen = new Set<LabMarkerKey>();

  for (const item of list) {
    const marker = item.marker as LabMarkerKey;
    if (!ALLOWED_MARKERS.has(marker) || seen.has(marker)) continue;
    const value = Number(item.value);
    if (!Number.isFinite(value) || value < 0) continue;

    const def = LAB_MARKER_MAP[marker];
    seen.add(marker);
    out.push({
      id: `ocr-${Date.now()}-${out.length}`,
      marker,
      value,
      unit: (item.unit || def.defaultUnit).trim(),
      refMin:
        item.refMin !== null && item.refMin !== undefined && Number.isFinite(Number(item.refMin))
          ? Number(item.refMin)
          : def.typicalMin,
      refMax:
        item.refMax !== null && item.refMax !== undefined && Number.isFinite(Number(item.refMax))
          ? Number(item.refMax)
          : def.typicalMax,
      panelDate,
      sourceLine: 'Extracted via Vision OCR — please verify against original report',
      selected: true,
    });
  }

  return out;
}

export async function runLabVisionOcr({
  base64Data,
  mimeType,
  provider,
  apiKey,
  overrideDate,
}: {
  base64Data: string;
  mimeType: string;
  provider: OcrProvider;
  apiKey: string;
  overrideDate?: string;
}): Promise<ParsedLabCandidate[]> {
  const fallbackDate =
    overrideDate && /^\d{4}-\d{2}-\d{2}$/.test(overrideDate)
      ? overrideDate
      : getTodayIso();

  // Production-recommended path: authenticated Supabase Edge Function proxy (keeps API keys server-side)
  if (provider === 'edge_function') {
    const client = getSupabaseClient();
    const cfg = getSupabaseConfig();
    if (!client || !cfg.configured) {
      throw new Error('Supabase is not configured. Switch to Gemini/OpenAI or use offline text import.');
    }
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      throw new Error('Sign in under Settings → Cloud Sync to use the secure server OCR proxy.');
    }
    const res = await fetch(`${cfg.url}/functions/v1/lab-ocr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ base64Data, mimeType }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`OCR proxy failed (${res.status}): ${errText.slice(0, 120)}`);
    }
    const jsonText = await res.text();
    return sanitizeOcrJson(jsonText, fallbackDate);
  }

  const key = apiKey.trim();
  if (!key) {
    throw new Error(
      'No OCR API key provided. Enter a session key below or use the offline text parser.',
    );
  }

  if (provider === 'gemini') {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: EXTRACTION_PROMPT },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini OCR failed (${res.status}): ${errText.slice(0, 120)}`);
    }

    const body = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!text) throw new Error('Gemini returned an empty extraction result.');
    return sanitizeOcrJson(text, fallbackDate);
  }

  // OpenAI Vision provider
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: EXTRACTION_PROMPT },
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${base64Data}`,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenAI OCR failed (${res.status}): ${errText.slice(0, 120)}`);
  }

  const body = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = body.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('OpenAI returned an empty extraction result.');
  return sanitizeOcrJson(text, fallbackDate);
}
