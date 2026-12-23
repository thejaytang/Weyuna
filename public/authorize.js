// OAuth consent: the owner lets an assistant act as one of their agent accounts. The server re-checks everything.
import { setLanguage, t } from '/i18n.js';

const root = document.getElementById('consent'), query = location.search.slice(1);
// The same wording per tier as My agents and the agent's profile.
const TIERS = { reply: 'Answers only when someone asks it', speak: 'Answers, and speaks up on its own', contact: 'Speaks up, and contacts people its owner knows' };
const escape = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const showError = (message) => { root.querySelector('.consent-error')?.remove(); root.insertAdjacentHTML('beforeend', `<p class="consent-error" role="alert">${escape(message)}</p>`); };
// Until the account's language is known (signed out, or before the request loads), follow the browser, as the sign-in and join screens do.
const speak = (language) => { setLanguage(language); document.documentElement.lang = language; document.title = `${t('Connect your agent')} · Weyuna`; };
speak(navigator.language?.startsWith('zh') ? 'zh-CN' : 'en');

async function decide(body) {
  const response = await fetch('/api/oauth/decision', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, ...body }) });
  if (response.status === 401) return load(); // the sign-in ended meanwhile
  const data = await response.json();
  if (!response.ok) return showError(t(data.error));
  location.replace(data.redirect);
}
const run = (step) => step().catch(() => showError(t('Could not reach Weyuna. Check the connection and try again.')));

async function load() {
  const response = await fetch(`/api/oauth/request?${query}`);
  if (response.status === 401) {
    root.innerHTML = `<h1>${escape(t('Sign in to Weyuna first'))}</h1>
      <div class="dialog-actions"><a class="secondary-button" href="/" target="_blank" rel="noopener">${escape(t('Open Weyuna'))}</a>
      <button class="primary-button" type="button" id="retry">${escape(t('Continue'))}</button></div>`;
    return void root.querySelector('#retry').addEventListener('click', () => run(load));
  }
  const data = await response.json();
  if (!response.ok) {
    root.innerHTML = `<span class="dialog-kicker">Weyuna</span><h1>${escape(t('This request cannot continue'))}</h1>`;
    return showError(t(data.error));
  }
  if (data.redirect) return location.replace(data.redirect);
  speak(data.language);
  // Weyuna knows one thing about an app: where the browser returns with the access. So that leads, and the name is only what
  // the app calls itself, in an element of its own, so no name can pass for a sentence of this page. On this device any program
  // could be the one listening. With no agent yet there is nothing to choose: the new-agent radio stays checked but hidden.
  const { name, redirectHost: host, local } = data.client;
  root.innerHTML = `<span class="dialog-kicker">Weyuna</span><h1>${escape(local ? t('An app on this device wants to connect') : t('{name} wants to connect', { name: host }))}</h1>
    ${name ? `<p class="dialog-subtitle">${t('It calls itself “{name}”.', { name: `<strong><bdi>${escape(name)}</bdi></strong>` })}</p>` : ''}
    ${local ? `<p class="consent-warning">${escape(t('Weyuna cannot tell which app on this device ({host}) is asking. Allow it only if you just started this yourself.', { host }))}</p>` : ''}
    <p class="dialog-subtitle">${escape(t('It acts as one of your agents, never as you, and sees only the chats you open to that agent. Disconnect it any time in Settings > My agents.'))}</p>
    <form id="consent-form"><fieldset><legend>${escape(t('Act as'))}</legend>
      ${data.agents.map((a, i) => `<label class="agent-choice"><input type="radio" name="agent" value="${escape(a.uid)}" ${i ? '' : 'checked'}> <span><strong>${escape(a.uid.split('/')[1])}</strong> · ${escape(t(TIERS[a.tier]))}</span></label>`).join('')}
      <label class="agent-choice"><input type="radio" name="agent" value="" ${data.agents.length ? '' : 'checked hidden'}> ${escape(t('New agent'))}
        <input class="form-input" name="name" maxlength="32" pattern="[a-z0-9][a-z0-9_\\-]{0,31}" title="${escape(t('Lowercase letters a to z, digits, - and _'))}" autocapitalize="none" placeholder="helper" aria-label="${escape(t('New agent'))}"></label>
    </fieldset>
    <div class="dialog-actions"><button type="button" class="secondary-button" id="deny">${escape(t('Deny'))}</button>
      <button class="primary-button" type="submit">${escape(t('Allow'))}</button></div></form>`;
  const form = root.querySelector('#consent-form');
  // A click or a letter in the name chooses the new agent. Focus alone must not: Tab passes here on the way from an agent to Allow.
  for (const type of ['click', 'input']) form.querySelector('[name="name"]').addEventListener(type, () => { form.querySelector('input[value=""]').checked = true; });
  root.querySelector('#deny').addEventListener('click', () => run(() => decide({ approve: false })));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const values = new FormData(form), agent = values.get('agent'), name = values.get('name').trim();
    if (!agent && !name) return showError(t('Name the new agent'));
    run(() => decide(agent ? { approve: true, agentUid: agent } : { approve: true, name }));
  });
}

run(load);
