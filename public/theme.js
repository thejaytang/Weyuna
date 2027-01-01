// A classic script in <head>, so the sign-in, join and consent pages paint in the right theme before any module runs.
// The account's choice is remembered on this device by the app; with none (signed out), the system's preference decides.
function applyTheme() {
  const choice = localStorage.getItem('weyuna.theme');
  const dark = choice === 'dark' || (choice !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#111312' : '#efefef');
}
applyTheme();

// The app's files did not all come, or are of two versions: the line dropped, or was slow just after an update and the browser had an old one.
// Nothing of it runs then, so this loads the page once more, later each time.
addEventListener('error', ({ target, error }) => {
  if (window.started || !document.getElementById('boot-screen') || !(target.tagName === 'SCRIPT' || error instanceof SyntaxError)) return;
  const tries = Number(sessionStorage.getItem('weyuna.tries')) + 1;
  sessionStorage.setItem('weyuna.tries', tries);
  setTimeout(() => location.reload(), Math.min(1000 * 2 ** tries, 60_000));
}, true);
