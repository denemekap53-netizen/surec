// Supabase istemcisi. Girişte alınan oturum anahtarı her isteğe eklenir;
// veritabanındaki RLS kuralları kullanıcıyı bu anahtardan tanır.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, isConfigured } from "../config.js";
import { state } from "../state.js";

const fetchWithSession = (input, init = {}) => {
  const headers = new Headers(init.headers);
  const token = state.currentProfile?.session_token;
  if (token) headers.set("x-portal-token", token);
  return fetch(input, { ...init, headers });
};

export const supabase = isConfigured
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: fetchWithSession }
    })
  : null;
