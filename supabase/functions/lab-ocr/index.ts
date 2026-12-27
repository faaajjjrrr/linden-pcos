// Linden PCOS Companion — Secure Server-Side Vision OCR Proxy (Supabase Edge Function)
// Deploy with:
//   supabase secrets set GEMINI_API_KEY=your_key_here
//   supabase functions deploy lab-ocr
//
// Keeps provider API keys 100% off client devices and verifies the signed-in user JWT.

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_MARKERS = [
  'fasting_insulin',
  'fasting_glucose',
  'hba1c',
  'total_testosterone',
  'free_testosterone',
  'dheas',
  'shbg',
  'lh',
  'fsh',
  'amh',
  'tsh',
  'prolactin',
  'vitamin_d',
];

const EXTRACTION_PROMPT = `Extract ONLY numeric lab results matching these exact marker keys:
${ALLOWED_MARKERS.join(', ')}

Ignore patient name, DOB, address, phone number, or clinic identifiers.
Return STRICT JSON only:
{
  "panelDate": "YYYY-MM-DD or null",
  "results": [
    { "marker": "exact_marker_key", "value": 12.4, "unit": "µIU/mL", "refMin": 2, "refMax": 15 }
  ]
}`;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS });
  }

  try {
    // 1. Verify authenticated Supabase user session
    const authHeader = req.headers.get('Authorization') ?? '';
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } },
    );
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    // 2. Validate request body & cap upload size (~6 MB base64 ≈ ~4.5 MB file)
    const { base64Data, mimeType } = await req.json();
    if (
      typeof base64Data !== 'string' ||
      base64Data.length < 16 ||
      base64Data.length > 8_000_000 ||
      typeof mimeType !== 'string' ||
      !/^(image\/(jpeg|png|webp|heic)|application\/pdf)$/i.test(mimeType)
    ) {
      return new Response(JSON.stringify({ error: 'Invalid file payload or type.' }), {
        status: 400,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    const geminiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
    if (!geminiKey) {
      return new Response(JSON.stringify({ error: 'Server OCR key not configured.' }), {
        status: 500,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    // 3. Forward securely to Gemini Flash with strict JSON response mode
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: EXTRACTION_PROMPT },
                { inlineData: { mimeType, data: base64Data } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
          },
        }),
      },
    );

    if (!resp.ok) {
      return new Response(JSON.stringify({ error: `Upstream OCR error (${resp.status}).` }), {
        status: 502,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    const json = await resp.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    const parsed = JSON.parse(text);

    // 4. Filter strictly to allowlisted PCOS marker keys before returning
    const safeResults = (Array.isArray(parsed?.results) ? parsed.results : []).filter(
      (r: { marker?: string; value?: unknown }) =>
        typeof r?.marker === 'string' &&
        ALLOWED_MARKERS.includes(r.marker) &&
        Number.isFinite(Number(r?.value)),
    );

    return new Response(
      JSON.stringify({
        panelDate: parsed?.panelDate ?? null,
        results: safeResults,
      }),
      {
        status: 200,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      },
    );
  } catch {
    return new Response(JSON.stringify({ error: 'OCR proxy failed.' }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
});
