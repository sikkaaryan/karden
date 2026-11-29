import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sign in to your guest profile first." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) return json({ error: "Account service is not configured." }, 500);

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser(token);
    if (userError || !user) return json({ error: "Your session expired. Refresh KARDEN and try again." }, 401);
    if (!user.is_anonymous) return json({ error: "This profile already has a permanent account. Use Sign in instead." }, 409);

    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
    if (password.length < 8 || password.length > 128) return json({ error: "Password must be between 8 and 128 characters." }, 400);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await admin.auth.admin.updateUserById(user.id, {
      email,
      password,
      email_confirm: true,
    });
    if (error) return json({ error: error.message }, 400);
    if (!data.user || data.user.is_anonymous) {
      return json({ error: "Supabase did not finish converting this guest profile. No profile data was moved." }, 500);
    }

    // Admin credential updates can invalidate the guest refresh token. Issue a
    // fresh password session explicitly and return it for the browser to adopt.
    const passwordClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: signedIn, error: signInError } = await passwordClient.auth.signInWithPassword({
      email,
      password,
    });
    if (signInError || !signedIn.session) {
      return json({ error: "Your account was created, but KARDEN could not start the new session. Please sign in with the email and password you just created." }, 500);
    }
    return json({ success: true, session: signedIn.session });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not create your account." }, 500);
  }
});
