import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { CIHUY_SUPABASE } from "../api/config.js";

export const supabase = createClient(
  CIHUY_SUPABASE.url,
  CIHUY_SUPABASE.anonKey,
  {
    auth: { persistSession: true, autoRefreshToken: true },
  }
);

const GUEST_EXPIRES_KEY = "cihuy_guest_expires_at";
const GUEST_TTL_MS = 30 * 60 * 1000;

export function startGuestSession30m() {
  const expiresAt = Date.now() + GUEST_TTL_MS;
  localStorage.setItem(GUEST_EXPIRES_KEY, String(expiresAt));
  return expiresAt;
}

export function isGuestSessionValid() {
  const raw = localStorage.getItem(GUEST_EXPIRES_KEY);
  if (!raw) return false;
  return Date.now() < Number(raw);
}

export async function saveSafetyInfo({ id = "active-yard-info", title, body, is_active = true }) {
  const { data, error } = await supabase
    .from("safety_info")
    .upsert(
      {
        id,
        title,
        body,
        is_active,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    )
    .select()
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function fetchActiveSafetyInfo() {
  const { data, error } = await supabase
    .from("safety_info")
    .select("id, title, body, is_active, updated_at")
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export function subscribeSafetyInfo(onUpdate) {
  const channel = supabase
    .channel("cihuy-safety-info")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "safety_info" },
      async () => {
        const latest = await fetchActiveSafetyInfo();
        onUpdate(latest);
      }
    )
    .subscribe();

  const onVisible = async () => {
    if (document.visibilityState === "visible") {
      const latest = await fetchActiveSafetyInfo();
      onUpdate(latest);
    }
  };
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    supabase.removeChannel(channel);
  };
}
