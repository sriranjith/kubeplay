export function sitePath(path = '') {
  return import.meta.env.BASE_URL + path
}

export function onCallPath(shared = false) {
  return sitePath(shared ? '?on-call=checkout&replay=1' : '?on-call=checkout')
}

export function productionMapPath() {
  return sitePath('?map=production')
}

export function isLocalSite() {
  return ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
}

export function usesLivePractice(mode: string | null) {
  return isLocalSite() && (mode === 'local' || (!mode && import.meta.env.DEV))
}
