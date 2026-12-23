// A classic script in <head>, so the sign-in, join and consent pages paint in the right theme before any module runs.
// The account's choice is remembered on this device by the app; with none (signed out), the system's preference decides.
function applyTheme() {
  const choice = localStorage.getItem('weyuna.theme');
  const dark = choice === 'dark' || (choice !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101114' : '#ffffff');
}
applyTheme();
