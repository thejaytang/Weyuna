// The devices page: switch each frame's system, and scale the stage to the window.
const stage = document.getElementById('stage');

function choose(group, frameId, appId) {
  for (const button of document.querySelectorAll(`[data-${group}]`)) {
    button.addEventListener('click', () => {
      const os = button.dataset[group];
      for (const b of document.querySelectorAll(`[data-${group}]`)) b.setAttribute('aria-pressed', String(b === button));
      document.getElementById(frameId).dataset.os = os;
      document.getElementById(appId).src = `/?platform=${os}`;
    });
  }
}
choose('phone', 'phone', 'phone-app');
choose('desktop', 'window', 'desktop-app');

function fit() {
  stage.style.transform = 'translateX(-50%)';
  const { width, height } = stage.getBoundingClientRect();
  const scale = Math.min(1, (innerWidth - 48) / width, (innerHeight - 86 - 44) / height);
  stage.style.transform = `translateX(-50%) scale(${scale})`;
}
addEventListener('resize', fit);
fit();
