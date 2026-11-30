import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  '';

export const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: false,
        },
      })
    : null;

export async function checkSupabaseConnectivity(): Promise<{ connected: boolean; detail: string }> {
  try {
    const res = await fetch('/api/auth/status');
    const data = (await res.json()) as {
      dbEngine?: string;
      supabaseUrl?: string;
      postgresHost?: string;
    };
    if (data.dbEngine === 'postgres') {
      return {
        connected: true,
        detail: `নতুন Supabase PostgreSQL সংযুক্ত (${data.postgresHost || 'Direct Pooler'})।`,
      };
    }
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
      return {
        connected: false,
        detail: 'বর্তমানে SQLite চলছে; নতুন Supabase প্রজেক্টের জন্য DATABASE_URL ও VITE_SUPABASE_URL সেট করুন।',
      };
    }
    const restRes = await fetch(`${SUPABASE_URL}/rest/v1/`, {
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
      },
    });
    if (restRes.ok || restRes.status === 200 || restRes.status === 404) {
      return { connected: true, detail: 'Supabase API গেটওয়ে সচল রয়েছে।' };
    }
    return { connected: false, detail: `HTTP ${restRes.status}` };
  } catch (err) {
    return { connected: false, detail: err instanceof Error ? err.message : 'সংযোগ ব্যর্থ' };
  }
}
