// Platform detection used by onboarding and the import soft-warning.

export function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export function isIOS() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // iPadOS 13+ reports as Mac but has touch.
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}
