export function sitePath(path = '') {
  return import.meta.env.BASE_URL + path
}

export function isLocalSite() {
  return ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
}

export function usesLivePractice(mode: string | null) {
  return isLocalSite() && (mode === 'local' || (!mode && import.meta.env.DEV))
}
