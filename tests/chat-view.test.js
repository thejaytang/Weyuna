import test from 'node:test';
import assert from 'node:assert/strict';
import { agoText, calledAgent, firstName, madeFrom, mentionChoices, mentionAt, mentionsIn, richText, speakerView, withNames } from '../public/chat-view.js';
import { setLanguage } from '../public/i18n.js';
import { browserOf, installSteps, platformOf, shortcut } from '../public/platform.js';

test('names and UIDs that match a label of the interface are not translated', () => {
  setLanguage('zh-CN');
  try {
    const owner = { id: 'you', name: 'Settings', username: 'settings', online: true };
    const agent = { id: 'you/dots', name: 'you/dots', ownerUid: 'you', type: 'agent' };
    const view = speakerView(agent, 'me', owner);
    assert.deepEqual([view.name, view.via], ['Settings', 'you/dots']);
    const rows = mentionChoices({ memberIds: ['you'], openAgents: ['you/dots'] }, [owner], 'me', '').rows;
    assert.deepEqual(rows.map(({ label, note }) => [label, note]), [['Settings', '@you'], ['Settings 的 dots', '@you/dots']]);
  } finally { setLanguage('en'); }
});

test('what begins with the name of my own agent is said to it, what only speaks of it is not', () => {
  const called = (text) => { const v = calledAgent(text, ['mia/dot', 'mia/dots']); return v && [v.uid.slice(4), v.words]; };
  for (const text of ['@dots ask her', '@dots, ask her', '＠Dots，ask her', 'dots, ask her', 'Dots : ask her', '@mia/dots ask her']) assert.deepEqual(called(text), ['dots', 'ask her'], text);
  assert.deepEqual([called('@dots帮我问问谁有桌子'), called('dots：帮我问问'), called('@dots')], [['dots', '帮我问问谁有桌子'], ['dots', '帮我问问'], ['dots', '']]);
  for (const text of ['dots 说周六可以', 'dots asks for Friday', '@dotsy hi', 'dotsy, hi', 'Ask @dots', 'polka dots, please', '@ava ask dots']) assert.equal(called(text), null, text);
});

test('what I had typed went with a goal I made of it, and stays for the chat when I wiped it and wrote another', () => {
  for (const [was, now] of [['', 'ask her'], ['ask hre whether Friday suits', 'ask her whether Friday suits'], ['周六可以吗', '问问她周六可以吗，要几点'], ['Friday at ten ', 'tell her Friday at ten, please'], ['好', '好的，问她几点']]) assert.equal(madeFrom(was, now), true, now);
  for (const [was, now] of [['I may be late, because', 'what does she mean'], ['我可能晚到，因为', '我该怎么回她'], ['Which day?', 'Help me reply']]) assert.equal(madeFrom(was, now), false, now);
});

test('someone whose name starts with an emoji is called by the word after it, in a sentence and in a mention', () => {
  assert.deepEqual(['Ava Chen', '🌿 Ava', '🌸 小雨', '🌸小雨', '✨ ✨', '李雷', "O'Neil B."].map(firstName), ['Ava', 'Ava', '小雨', '🌸小雨', '✨ ✨', '李雷', "O'Neil"]);
  assert.equal(speakerView({ id: 'ava/pip', name: 'pip', ownerUid: 'ava', type: 'agent' }, 'me', { name: '🌿 Ava' }).name, '🌿 Ava');
  assert.deepEqual(mentionsIn('@ava and @🌿 Ava', [['ava', '🌿 Ava']]).mentions, ['ava']);
});

test('the list of names puts the one meant first, and says what is worth knowing about each', () => {
  const person = (id, name, more) => ({ id, name, username: id, online: true, ...more });
  const users = [person('me', 'Zoe'), person('u1', 'Joanna'), person('u2', 'Anna B.'), person('ann', 'Ann'), person('u4', 'Bob', { online: false }), person('u5', 'Cy', { online: false, status: { text: 'On leave' } })];
  const chat = { memberIds: users.map((u) => u.id), openAgents: ['me/anne', 'me/pip', 'u4/annex', 'u1/kit', 'u4/cy'] }, rows = (q, offline) => mentionChoices(chat, users, 'me', q, offline).rows;
  assert.deepEqual(rows('ann').map((r) => r.uid), ['ann', 'u2', 'u1', 'me/anne', 'u4/annex', 'u1/kit']);
  assert.deepEqual(rows('me/anne').map((r) => [r.uid, r.label, r.note]), [['me/anne', 'anne', '@me/anne · Your agent']]);
  assert.deepEqual(rows('bob').map((r) => r.note), ['@u4', '@u4/annex', '@u4/cy']);
  assert.deepEqual(rows('cy').map((r) => [r.uid, r.note]), [['u4/cy', '@u4/cy'], ['u5', '@u5']]);
  assert.deepEqual(rows('pip', ['me/pip', 'u1/kit']).map((r) => r.note), ['@me/pip · Your agent · not connected']);
  assert.deepEqual(rows('kit', ['me/pip', 'u1/kit']).map((r) => r.note), ['@u1/kit']); // whose it is not is not told
  assert.deepEqual(mentionChoices({ memberIds: ['ann'] }, users, 'me', '').rows.map((r) => r.uid), ['ann']);
});

test('how long ago my agent looked in is said in the largest unit that fits, and in Chinese with a space after the number', () => {
  const said = () => [0, 59, 60, 59 * 60, 3600, 47 * 3600, 90 * 86400].map((s) => agoText(new Date(1e12 - s * 1000).toISOString(), 1e12));
  assert.deepEqual(said(), ['just now', 'just now', '1 minute ago', '59 minutes ago', '1 hour ago', '1 day ago', '90 days ago']);
  setLanguage('zh-CN');
  try { assert.deepEqual(said(), ['刚刚', '刚刚', '1 分钟前', '59 分钟前', '1 小时前', '1 天前', '90 天前']); } finally { setLanguage('en'); }
});

test('a message is always a person\'s, and says which of their agents wrote it, and what may be done with it', () => {
  const say = (sender, owner, delivery) => { const v = speakerView(sender, 'me', owner, delivery); return [v.name, v.via, v.mine, v.delegated, v.canEdit, v.canDelete]; };
  assert.deepEqual(say({ id: 'me', name: 'Zoe' }), ['You', '', true, false, true, true]);
  assert.deepEqual(say({ id: 'ann', name: 'Ann' }, null, 'delegation_candidate'), ['Ann', '', false, false, false, false]);
  assert.deepEqual(say({ id: 'me/pip', name: 'pip', ownerUid: 'me', type: 'agent' }, { name: 'Zoe' }), ['You', 'pip', true, false, false, true]);
  assert.deepEqual(say({ id: 'ann/kit', name: 'kit', ownerUid: 'ann', type: 'agent' }, null, 'delegation_candidate'), ['ann', 'kit', false, true, false, false]);
  assert.deepEqual(say({ id: 'ann/kit', name: 'kit', ownerUid: 'ann', type: 'agent' }, { name: 'Ann' }, 'mentioned'), ['Ann', 'kit', false, false, false, false]);
  assert.equal(speakerView(undefined, 'me').name, 'Unknown');
});

test('100 people with 300 open accounts: bounded suggestions, people first, a name brings up its agents, and exact UID', () => {
  const users = Array.from({ length: 101 }, (_, i) => ({ id: `u${i}`, name: `Member ${i}`, username: `member${i}`, online: i % 2 === 0 }));
  const memberIds = users.slice(0, 100).map((u) => u.id);
  const chat = { memberIds, openAgents: memberIds.flatMap((id) => ['dots', 'duvet', 'relay'].map((a) => `${id}/${a}`)) };
  const search = (q) => mentionChoices(chat, users, 'u0', q);
  assert.equal(search('').total, 99 + 300); // everyone but me, and every agent
  assert.equal(search('').rows.length, 6);
  assert.ok(search('').rows.every((r) => !r.uid.includes('/')));
  assert.equal(search('dots').total, 100);
  assert.equal(search('dots').rows.length, 6);
  const inside = search('u99').rows;
  // Offline people can be mentioned: they see it when they return, and their delegate may answer now.
  assert.deepEqual(inside.map((r) => r.uid), ['u99', 'u99/dots', 'u99/duvet', 'u99/relay']);
  assert.deepEqual(search('u99/').rows.map((r) => r.uid), ['u99/dots', 'u99/duvet', 'u99/relay']);
  assert.equal(inside[0].note, '@u99');
  assert.equal(search('u99/duv').rows[0].uid, 'u99/duvet');
  assert.equal(search('u0/').rows.some((r) => r.uid === 'u0'), false);
  assert.equal(search('u100').total, 0);
  assert.equal(search('u99/private').total, 0);
});

test('mention replacement covers one token at the caret and leaves adjacent text intact', () => {
  const text = 'ask @mia/duvet about @ava/relay';
  const at = mentionAt(text, 9);
  assert.deepEqual(at, { start: 4, end: 14, query: 'mia/' });
  assert.equal(text.slice(0, at.start) + '@mia/dots' + text.slice(at.end), 'ask @mia/dots about @ava/relay');
  assert.equal(mentionAt('mail@example', 12), null);
  assert.equal(mentionAt('请@mia', 5).query, 'mia');
  assert.equal(mentionAt('请@mia', 1), null);
  assert.equal(mentionAt('hello @明', 8).query, '明');
  // Put in front of words, in any script, it leaves them alone.
  assert.equal(mentionAt('@明天开会', 1).end, 1);
  assert.equal(mentionAt('@an明天开会', 3).end, 3);
  assert.equal(mentionAt('@hello', 1).end, 1);
});

test('a mention is written by name, or typed by ID, kept by ID and read by name', () => {
  const who = [['leo', 'Leo Martin'], ['guest5300', '李雷'], ['guest77', '李雷雷'], ['mia', 'Mia Laurent'], ['mia/dots', "Mia's dots"], ['x1', 'Sam Lee'], ['x2', 'Sam Lee'], ['posing', 'mia']];
  for (const [typed, text, mentions] of [
    ['@Leo Martin, now?', '@leo, now?', ['leo']], ['@Leo and @leo', '@leo and @leo', ['leo']], ['@李雷你好，@李雷雷', '@guest5300你好，@guest77', ['guest5300', 'guest77']],
    ["@Mia's dots go", '@mia/dots go', ['mia/dots']], ['@mia/dots go', '@mia/dots go', ['mia/dots']], ["@Mia's turn", "@mia's turn", ['mia']],
    ['@Sam Lee or @x2', '@Sam Lee or @x2', ['x2']], ['a@leo.com, @leo.martin, @mia/pal', 'a@leo.com, @leo.martin, @mia/pal', []], ['nothing', 'nothing', []], ['https://x.org/@Leo and @Leo', 'https://x.org/@Leo and @leo', ['leo']],
  ]) assert.deepEqual(mentionsIn(typed, who), { text, mentions }, typed);
  // Addresses are left as they are. A name ends where a longer word does not go on, and Chinese goes on without a space.
  const more = [...who, ['sin', "Sinéad O'Connor"], ['ann', 'Анна'], ['leo/muse', "Leo's muse"]];
  for (const [typed, text, mentions] of [
    ['medium.com/@leo https://medium.com/@leo @leo@mastodon.social', 'medium.com/@leo https://medium.com/@leo @leo@mastodon.social', []],
    ['看 https://x.org/a，@李雷 好', '看 https://x.org/a，@guest5300 好', ['guest5300']], ['@李雷3点开会，@李雷OK吗', '@guest5300 3点开会，@guest5300 OK吗', ['guest5300']],
    ['@Leo Martin/@Sinéad O’Connor', '@leo/@sin', ['leo', 'sin']], ['@Leo’s muse- go', '@leo/muse - go', ['leo/muse']], ['@Leo- go, @Leo/-, @Leo-Ann', '@leo- go, @leo /-, @Leo-Ann', ['leo']],
    ['@Аннабель, @Анна', '@Аннабель, @ann', ['ann']], ['youtube.com/c/@leo, www.npmjs.com/package/@mia/dots', 'youtube.com/c/@leo, www.npmjs.com/package/@mia/dots', []],
    ['@李雷@李雷雷 三点', '@guest5300 @guest77 三点', ['guest5300', 'guest77']],
  ]) assert.deepEqual(mentionsIn(typed, more), { text, mentions }, typed);
  // An edit adds no mention, and a name still belongs to nobody while two here share it.
  assert.deepEqual(mentionsIn('@Sam, ask @Sam Fox', [['x1', 'Sam Fox'], [null, 'Sam Lee']]), { text: '@Sam, ask @x1', mentions: ['x1'] });
  const began = performance.now();
  mentionsIn('hello @all', Array.from({ length: 300 }, (_, i) => [`q${i}`, `Person${i} Name${i}`]));
  assert.ok(performance.now() - began < 300, 'a large group is as quick to write to: 5 ms, not a second');
  const crowd = Array.from({ length: 40 }, (_, i) => [`p${i}`, `P${i} Q`]);
  assert.equal(mentionsIn(crowd.map(([uid]) => `@${uid}`).join(' '), crowd).mentions.length, 32);
  assert.equal(mentionAt('https://medium.com/@al', 22), null);
  assert.equal(mentionAt('medium.com/@al', 14), null);
  assert.deepEqual(mentionsIn('@leo', []), { text: '@leo', mentions: [] });
  assert.equal(withNames('@guest5300 and @leo', ['guest5300'], (uid) => new Map(who).get(uid)), '@李雷 and @leo');
});

test('my side, actual author and editing rights are independent', () => {
  const ava = { id: 'ava', name: 'Ava' }, dots = { id: 'ava/dots', name: 'ava/dots', type: 'agent', ownerUid: 'ava' };
  assert.deepEqual(speakerView(dots, 'ava', ava, 'delegation_candidate'),
    { name: 'You', via: 'ava/dots', mine: true, delegated: true, canEdit: false, canDelete: true });
  assert.deepEqual(speakerView(dots, 'mia', ava, 'mentioned'),
    { name: 'Ava', via: 'ava/dots', mine: false, delegated: false, canEdit: false, canDelete: false });
  assert.equal(speakerView(ava, 'ava').canEdit, true);
  assert.equal(speakerView(ava, 'ava').name, 'You');
  assert.equal(speakerView(ava, 'mia').mine, false);
});

test('platforms: iPadOS counts as iOS, shortcuts use the system modifier, and every system gets install steps', () => {
  const ua = {
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
  };
  assert.deepEqual([platformOf(ua.iphone, 5), platformOf(ua.ipad, 5), platformOf(ua.ipad, 0), platformOf(ua.android, 5), platformOf(ua.windows)],
    ['ios', 'ios', 'mac', 'android', 'windows']);
  assert.deepEqual([shortcut('mac', 'K'), shortcut('ios', 'K'), shortcut('windows', 'K'), shortcut('other', 'K')], ['⌘ K', '⌘ K', 'Ctrl K', 'Ctrl K']);
  assert.match(installSteps('ios', 'chrome'), /Add to Home Screen/);
  assert.match(installSteps('mac', 'safari'), /Add to Dock/);
  assert.match(installSteps('mac', 'firefox'), /cannot install/);
  assert.match(installSteps('windows', 'firefox'), /Add to taskbar/); // since Firefox 143, on Windows only
  assert.match(installSteps('android', 'firefox'), /Add to Home screen/);
  assert.deepEqual(['windows', 'mac', 'other'].map((p) => installSteps(p, 'chrome')), Array(3).fill('Open the browser menu, then Install Weyuna.'));
  const kit = '(KHTML, like Gecko)';
  assert.deepEqual([`${kit} Chrome/140.0.0.0 Safari/537.36 Edg/140.0`, 'Gecko/20100101 Firefox/143.0', `${kit} CriOS/140 Mobile/15E148 Safari/604.1`, `${kit} FxiOS/143 Safari/605`, `${kit} Version/18.0 Safari/605.1.15`, 'curl/8'].map(browserOf),
    ['edge', 'firefox', 'chrome', 'firefox', 'safari', 'other']);
  assert.equal(platformOf('Mozilla/5.0 (X11; Linux x86_64)'), 'other');
});

test('a mention stands out by name, whether its text holds the ID or, from an agent, the name; an address stays as it is', () => {
  const nameOf = (uid) => ({ guest5300: '李雷', leo: 'Leo Martin' })[uid];
  for (const text of ['@guest5300 好', '@李雷 好']) assert.equal(richText(text, ['guest5300'], true, nameOf), '<bdi class="mention">@李雷</bdi> 好');
  assert.equal(richText('@李雷 好', [], true, nameOf), '@李雷 好');
  assert.equal(richText('@Leo, ask @leo', ['leo'], false, nameOf), '@Leo, ask <bdi class="mention">@Leo Martin</bdi>'); // a person meant another Leo, or nobody
  assert.match(richText('https://x.org/@leo', ['leo'], false, nameOf), />https:\/\/x\.org\/@leo</);
});
