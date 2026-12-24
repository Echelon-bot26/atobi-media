/* ============================================
   ATOBI MEDIA — admin code login (Edge Function)
   Verifies the 6-digit code with Supabase Auth on the server.
   The admin email never ships to the browser.
   ============================================ */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return reply({ error: 'Invalid request.' }, 400);
  }

  const code = String(payload?.code ?? '').trim();
  if (!/^\d{6}$/.test(code)) return reply({ error: 'Enter exactly 6 digits.' }, 400);

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  const email = Deno.env.get('ADMIN_EMAIL');
  if (!url || !key || !email) return reply({ error: 'Server is not configured.' }, 500);

  let res: Response;
  try {
    res = await fetch(`${url.replace(/\/$/, '')}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: code }),
    });
  } catch {
    return reply({ error: 'Sign-in service unavailable.' }, 503);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = String(data?.msg || data?.message || data?.error_description || '');
    return reply({ error: /invalid|credential/i.test(msg) ? 'Wrong code.' : (msg || 'Wrong code.') }, 401);
  }
  if (data?.user?.app_metadata?.portfolio_admin !== true) {
    return reply({ error: 'That account does not have access.' }, 403);
  }

  return reply({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
    user: { id: data.user.id, email: data.user.email },
  });
});
