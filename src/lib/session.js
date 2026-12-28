// Oturum bilgisinin tarayıcıda saklanması

export const SESSION_KEY = "portal_profile_session";

export function saveSessionProfile(profile) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(profile)); } catch {}
}

export function loadSessionProfile() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch { return null; }
}

export function clearSessionProfile() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch {}
}
