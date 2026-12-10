/**
 * Generates and persists a stable device fingerprint + human-readable device model label
 * (e.g. "Android Mobile (SM-A556E) • Chrome", "iPhone • Safari", "Windows PC • Chrome")
 * to enforce single-device binding per doctor account.
 */
const DEVICE_ID_KEY = 'cs_device_uid_v1'
const DOCTOR_SESSION_KEY = 'cs_doctor_session_v1'
const SUPABASE_AUTH_URL = 'https://jfcylymbqcbhebcdzdua.supabase.co/auth/v1/authorize'

export function startGoogleOAuthLogin() {
  const redirectTo = encodeURIComponent(window.location.origin + '/')
  window.location.href = `${SUPABASE_AUTH_URL}?provider=google&redirect_to=${redirectTo}`
}

export function extractGoogleOAuthTokenFromHash() {
  try {
    const hash = window.location.hash || ''
    if (!hash.includes('access_token=')) return null
    const params = new URLSearchParams(hash.replace(/^#/, ''))
    const token = params.get('access_token')
    if (token && window.history?.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    return token
  } catch {
    return null
  }
}

export function getDeviceIdentity() {
  let deviceId = ''
  try {
    deviceId = localStorage.getItem(DEVICE_ID_KEY) || ''
    if (!deviceId) {
      const rand =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
      deviceId = `${rand}_${screen.width}x${screen.height}`
      localStorage.setItem(DEVICE_ID_KEY, deviceId)
    }
  } catch {
    deviceId = `fallback_${navigator.userAgent.length}_${screen.width}x${screen.height}`
  }

  const ua = navigator.userAgent || ''
  let osLabel = 'Desktop'
  if (/Android/i.test(ua)) {
    const m = ua.match(/Android[^;]*;\s*([^)]+)\)/i)
    osLabel = m && m[1] ? `Android (${m[1].split('Build')[0].trim()})` : 'Android Mobile'
  } else if (/iPhone/i.test(ua)) {
    osLabel = 'iPhone (iOS)'
  } else if (/iPad/i.test(ua)) {
    osLabel = 'iPad (iPadOS)'
  } else if (/Windows/i.test(ua)) {
    osLabel = 'Windows PC'
  } else if (/Macintosh|Mac OS/i.test(ua)) {
    osLabel = 'Mac'
  }

  let browser = 'Browser'
  if (/Edg/i.test(ua)) browser = 'Edge'
  else if (/Chrome/i.test(ua)) browser = 'Chrome'
  else if (/Safari/i.test(ua)) browser = 'Safari'
  else if (/Firefox/i.test(ua)) browser = 'Firefox'

  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
  const deviceType = isMobileUa ? 'mobile' : 'desktop'

  return {
    deviceId,
    deviceType,
    deviceLabel: `${osLabel} • ${browser}`,
  }
}

export function loadSavedDoctorSession() {
  try {
    const raw = localStorage.getItem(DOCTOR_SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveDoctorSession(doctor) {
  try {
    localStorage.setItem(DOCTOR_SESSION_KEY, JSON.stringify(doctor))
  } catch {
    // ignore
  }
}

export function clearDoctorSession() {
  try {
    localStorage.removeItem(DOCTOR_SESSION_KEY)
  } catch {
    // ignore
  }
}
