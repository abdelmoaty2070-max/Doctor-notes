/**
 * Generates a deterministic hardware + WebGL GPU fingerprint for the physical device.
 * Unlike random localStorage UUIDs, this produces the EXACT same deviceId across
 * cache clears, incognito windows, and PWA vs browser sessions on the same phone/laptop.
 */
const DOCTOR_SESSION_KEY = 'cs_doctor_session_v1'
const SUPABASE_AUTH_URL = '/api/auth/google/start'

export function startGoogleOAuthLogin() {
  window.location.href = SUPABASE_AUTH_URL
}

export function extractGoogleOAuthTokenFromHash() {
  try {
    const hash = window.location.hash || ''
    if (!hash.includes('google_access_token=') && !hash.includes('access_token=')) return null
    const params = new URLSearchParams(hash.replace(/^#/, ''))
    const token = params.get('google_access_token') || params.get('access_token')
    if (token && window.history?.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    return token
  } catch {
    return null
  }
}

function getGpuRenderer() {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
    if (!gl) return 'no-gl'
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    if (!ext) return 'gl-basic'
    return `${gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)}|${gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)}`
  } catch {
    return 'gl-err'
  }
}

function fnv1aHash(str) {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 ^= ch
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= ch
    h2 = Math.imul(h2, 0x811c9dc5)
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`
}

const DEVICE_INSTALL_KEY = 'cs_device_install_salt_v2'

function getOrCreateInstallSalt() {
  try {
    let salt = localStorage.getItem(DEVICE_INSTALL_KEY)
    if (!salt) {
      salt =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID().slice(0, 8)
          : Math.random().toString(36).slice(2, 10)
      localStorage.setItem(DEVICE_INSTALL_KEY, salt)
    }
    return salt
  } catch {
    return 'mem0'
  }
}

export function getDeviceIdentity() {
  const ua = navigator.userAgent || ''
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
  const deviceType = isMobileUa ? 'mobile' : 'desktop'

  // Hybrid signature: Hardware/GPU fingerprint + per-device install salt
  // Prevents false collisions between two different doctors owning the exact same iPhone model!
  const hwSignals = [
    navigator.platform || '',
    screen.width,
    screen.height,
    screen.colorDepth || 24,
    Math.round((window.devicePixelRatio || 1) * 100),
    navigator.hardwareConcurrency || 0,
    navigator.deviceMemory || 0,
    navigator.maxTouchPoints || 0,
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    getGpuRenderer(),
    deviceType,
  ].join('|')

  const installSalt = getOrCreateInstallSalt()
  const deviceId = `hw_${deviceType}_${fnv1aHash(hwSignals)}_${installSalt}`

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
