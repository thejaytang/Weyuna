// The system Weyuna runs on, for small native conventions: shortcut labels, safe areas, install steps.

export const PLATFORMS = ['ios', 'android', 'mac', 'windows'];

// iPadOS reports itself as a Mac; touch points tell them apart.
export function platformOf(ua, touchPoints = 0) {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Macintosh|Mac OS X/.test(ua)) return 'mac';
  if (/Windows/.test(ua)) return 'windows';
  return 'other';
}

export function browserOf(ua) {
  if (/Edg\//.test(ua)) return 'edge';
  if (/Firefox\/|FxiOS/.test(ua)) return 'firefox';
  if (/Chrome\/|CriOS/.test(ua)) return 'chrome';
  if (/Safari\//.test(ua)) return 'safari';
  return 'other';
}

// What somebody knows the thing they hold by, with the browser on it: each browser on it is in, or out, by itself.
export function deviceName(ua, touchPoints) {
  const system = { ios: /iPhone|iPod/.test(ua) ? 'iPhone' : 'iPad', android: 'Android', mac: 'Mac', windows: 'Windows', other: /Linux/.test(ua) && 'Linux' }[platformOf(ua, touchPoints)];
  const browser = /MicroMessenger/.test(ua) ? 'WeChat' : { edge: 'Edge', firefox: 'Firefox', chrome: 'Chrome', safari: 'Safari' }[browserOf(ua)];
  return [system, browser].filter(Boolean).join(' · ');
}

export const shortcut = (platform, key) => (['mac', 'ios'].includes(platform) ? `⌘ ${key}` : `Ctrl ${key}`);

// How to install when the browser shows no install prompt (Chrome and Edge do, on Windows, Mac and Android).
// On iOS every browser adds to the Home Screen from the Share menu (iOS 16.4+ for browsers other than Safari).
export function installSteps(platform, browser) {
  if (platform === 'ios') return 'Tap Share, then Add to Home Screen.';
  if (platform === 'android') return 'Open the browser menu, then Install app or Add to Home screen.';
  if (platform === 'mac' && browser === 'safari') return 'In Safari, choose File > Add to Dock.';
  if (platform === 'windows' && browser === 'firefox') return 'In Firefox, choose Add to taskbar in the address bar.';
  if (browser === 'firefox') return 'Firefox on this computer cannot install apps. Open Weyuna in Chrome, Edge or Safari to install it.';
  return 'Open the browser menu, then Install Weyuna.';
}
