import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agoText, asksByName, asksOthers, asksSomething, asksTheSame, asMyOwn, calledAgent, confides, eitherOn, firstName, gistOf, goalAsks, headMarkup, isAnswer, madeFrom, mentionAt, mentionChoices, mentionsIn, nowHeard, onClock, onMyClock, openQuestion, questionToMe, remindAt, richText, saysHour, sharedFirst, shortLength, silentSince, speakerView, unreadIn, voiceSeconds, voiceWidth, wasHeard, wholeWords, withNames, withoutForWhom, withoutNames, justYes } from '../public/chat-view.js';
import { setLanguage } from '../public/i18n.js';
import { browserOf, deviceName, installSteps, platformOf, shortcut } from '../public/platform.js';

test('names and UIDs that match a label of the interface are not translated', () => {
  setLanguage('zh-CN');
  try {
    const owner = { id: 'you', name: 'Settings', username: 'settings', online: true };
    const agent = { id: 'you/dots', name: 'you/dots', ownerUid: 'you', type: 'agent' };
    const view = speakerView(agent, 'me', owner);
    assert.deepEqual([view.name, view.via], ['Settings', 'you/dots']);
    assert.deepEqual(mentionChoices({ memberIds: ['you'] }, [owner], 'me', '').rows.map((r) => r.label), ['Settings']);
  } finally { setLanguage('en'); }
});

test('what calls my own agent by name is said to it, what only speaks of it is not', () => {
  const called = (text) => { const v = calledAgent(text, ['mia/dot', 'mia/dots']); return v && [v.uid.slice(4), v.words]; };
  for (const text of ['@dots ask her', '@dots, ask her', '＠Dots，ask her', 'dots, ask her', 'Dots : ask her', '@mia/dots ask her']) assert.deepEqual(called(text), ['dots', 'ask her'], text);
  assert.deepEqual([called('@dots帮我问问谁有桌子'), called('dots：帮我问问'), called('@dots')], [['dots', '帮我问问谁有桌子'], ['dots', '帮我问问'], ['dots', '']]);
  for (const text of ['周六谁带桌子 @dots 帮我问下', '周六谁带桌子@dots，帮我问下']) assert.deepEqual(called(text), ['dots', '周六谁带桌子 帮我问下'], text); // wherever it stands
  for (const text of ['dots 说周六可以', 'dots 刚说，周六可以', 'dots asks for Friday', '@dotsy hi', '@dots-2 hi', 'dotsy, hi', 'polka dots, please', '@ava ask dots', '@leo/dots hi', 'mia@dots.com', 'https://x.org/@dots/1'])
    assert.equal(called(text), null, text);
});

test('what I had typed went with a goal I made of it, and stays for the chat when I wiped it and wrote another', () => {
  for (const [was, now] of [['', 'ask her'], ['ask hre whether Friday suits', 'ask her whether Friday suits'], ['周六可以吗', '问问她周六可以吗，要几点'], ['Friday at ten ', 'tell her Friday at ten, please'], ['好', '好的，问她几点']]) assert.equal(madeFrom(was, now), true, now);
  for (const [was, now] of [['I may be late, because', 'what does she mean'], ['我可能晚到，因为', '我该怎么回她'], ['Which day?', 'Help me reply']]) assert.equal(madeFrom(was, now), false, now);
});

test('someone whose name starts with an emoji is called by the word after it, in a sentence and in a mention', () => {
  assert.deepEqual(['Ava Chen', '🌿 Ava', '🌸 小雨', '🌸小雨', '✨ ✨', '李雷', "O'Neil B."].map(firstName), ['Ava', 'Ava', '小雨', '🌸小雨', '✨ ✨', '李雷', "O'Neil"]);
  assert.deepEqual([...sharedFirst(['Leo Martin', '🌿 leo Kim', 'Ava Chen', '阿乐', '阿乐 二号', '小雨'])], ['leo', '阿乐']); // there they go by their whole names
  assert.equal(speakerView({ id: 'ava/pip', name: 'pip', ownerUid: 'ava', type: 'agent' }, 'me', { name: '🌿 Ava' }).name, '🌿 Ava');
  assert.deepEqual(mentionsIn('@ava and @🌿 Ava', [['ava', '🌿 Ava']]).mentions, ['ava']);
});

test('the @ list has the people of the chat by name alone and my own agents, the one meant first, and no agent of anybody else', () => {
  const person = (id, name) => ({ id, name, username: `${id}-name`, online: false });
  const users = [person('me', 'Zoe'), person('u1', 'Joanna'), person('u2', 'Anna B.'), person('ann', 'Ann'), person('u4', 'Bob'), person('u5', 'Bob'), person('out', 'Annika')];
  const chat = { memberIds: users.slice(0, 6).map((u) => u.id), openAgents: ['u4/annex', 'u1/kit'] }, rows = (q) => mentionChoices(chat, users, 'me', q, ['me/anne', 'me/pip']).rows.map((r) => [r.uid, r.label, r.note]);
  assert.deepEqual(rows('ann'), [['ann', 'Ann', ''], ['u2', 'Anna B.', ''], ['u1', 'Joanna', ''], ['me/anne', 'anne', 'Your agent']]); // mine also when it does not read this chat
  assert.deepEqual([rows('me/anne'), rows('kit'), rows('annex')], [[['me/anne', 'anne', 'Your agent']], [], []]);
  assert.deepEqual(rows('bob').map((r) => r[2]), ['@u4-name', '@u5-name']); // only this tells the two apart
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

test('the title of a matter says what it is about, not for whom an agent asks nor whom it calls', () => {
  const names = { mia: '米粒', sora: '苏苏', leo: '阿乐' }, gist = (text) => gistOf(text, Object.keys(names), (uid) => names[uid]);
  for (const [text, title] of [
    ['帮阿乐问一下：周六出摊前先试摆一次？一小时就够，@mia @sora 哪天有空', '周六出摊前先试摆一次？'],
    ['Asking for Leo: a practice run before Saturday? One hour is enough. @mia @sora, which day suits you?', 'A practice run before Saturday?'],
    ['帮米粒问一下：周六谁带什么？@leo 桌子你有吧 @sora 蜡烛够不够', '周六谁带什么？桌子你有吧 苏苏 蜡烛够不够'], // what is too short to say it takes the next sentence along
    ['帮阿乐问一下：@mia 和 @sora 什么时候方便？', '什么时候方便？'],
    ['@leo can you bring the table?', 'Can you bring the table?'],
    ['把钥匙给 @sora 行吗', '把钥匙给 苏苏 行吗'], // here the name is part of it
    ['写到 leo@example.org，18.30 见。明天说', '写到 leo@example.org，18.30 见'],
    ['看看 https://example.org/@leo/x?a=1 好吗', '看看 https://example.org/@leo/x?a=1 好吗'],
    ['帮阿乐问一下：', '帮阿乐问一下：'], ['@mia', '@米粒'], ['OK', 'OK'],
  ]) assert.equal(gist(text), title);
  assert.equal(withoutForWhom('帮阿乐问一下：周六来吗？'), '周六来吗？');
  assert.equal(withoutForWhom('帮我问一下苏苏：周六来吗？'), '帮我问一下苏苏：周六来吗？');
});

test('in a chat of 100 people the @ list stays short, has my own agent, and finds one by exact UID', () => {
  const users = Array.from({ length: 101 }, (_, i) => ({ id: `u${i}`, name: `Member ${i}`, username: `member${i}` }));
  const search = (q) => { const { rows, total } = mentionChoices({ memberIds: users.slice(0, 100).map((u) => u.id) }, users, 'u0', q, ['u0/dots']); return [rows.map((r) => r.uid), total]; };
  assert.deepEqual([search('')[0].length, search('')[0].at(-1), search('')[1]], [6, 'u0/dots', 99 + 1]);
  assert.deepEqual([search('u99'), search('u100')], [[['u99'], 1], [[], 0]]);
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
  const wechat = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x18003233) NetType/WIFI Language/zh_CN';
  assert.deepEqual([deviceName(ua.iphone, 5), deviceName(ua.ipad, 5), deviceName(ua.ipad, 0), deviceName(ua.windows), deviceName(wechat, 5), deviceName('curl/8')],
    ['iPhone', 'iPad', 'Mac', 'Windows computer', 'iPhone · WeChat', '']);
});

test('a mention stands out by name, whether its text holds the ID or, from an agent, the name; an address stays as it is', () => {
  const nameOf = (uid) => ({ guest5300: '李雷', leo: 'Leo Martin' })[uid];
  for (const text of ['@guest5300 好', '@李雷 好']) assert.equal(richText(text, ['guest5300'], true, nameOf), '<bdi class="mention">@李雷</bdi> 好');
  assert.equal(richText('@李雷 好', [], true, nameOf), '@李雷 好');
  assert.equal(richText('@Leo, ask @leo', ['leo'], false, nameOf), '@Leo, ask <bdi class="mention">@Leo Martin</bdi>'); // a person meant another Leo, or nobody
  assert.match(richText('https://x.org/@leo', ['leo'], false, nameOf), />https:\/\/x\.org\/@leo</);
});

test('my agent reminds halfway or three hours after I asked, on the full hour and never at night', () => {
  const at = (day, hour, minute = 0) => new Date(2027, 0, day, hour, minute), said = (...args) => { const v = remindAt(...args); return v && new Date(v).toString().slice(8, 21).replace(' 2027', ''); };
  for (const [now, asked, until, want] of [
    [at(4, 14, 20), at(4, 14, 13), at(4, 22), '04 18:00'], // three hours after I asked
    [at(4, 18, 30), at(4, 18, 29), at(4, 22), '04 21:00'], // halfway
    [at(4, 15), at(4, 10), at(4, 22), '04 15:00'], // now: I asked long ago
    [at(4, 20, 31), at(4, 20, 30), at(5, 12), '05 09:00'], // eleven at night becomes the morning
    [at(4, 23), at(4, 10), at(5, 12), '05 09:00'], [at(5, 2), at(5, 1), at(5, 12), '05 09:00'],
    [at(5, 6), at(4, 10), at(5, 8), null], // my time comes first
  ]) assert.equal(said(asked, until.toISOString(), now), want, `${now}`);
});

test('what my agent asked, or I did, as a line I send myself', () => {
  const nameOf = (uid) => ({ ava: 'Ava', sora: 'Sora' })[uid];
  for (const [text, mentions, line] of [['Asking for Mia: @sora @ava, who brings what on Saturday?', ['sora', 'ava'], 'Who brings what on Saturday?'], ['帮米粒问一下：@sora @ava 周六谁带什么？', ['sora', 'ava'], '周六谁带什么？'],
    ['who brings what on saturday?', [], 'who brings what on saturday?']]) assert.equal(asMyOwn(text, mentions, nameOf), line);
});

test('"dots 帮我问一下…" is for my agent, "dots 说…" for my friends', () => {
  const { forIt, forThem } = JSON.parse(readFileSync(new URL('./fixtures/asks-by-name.json', import.meta.url), 'utf8')), mine = ['mia/muse', 'mia/dots'];
  assert.deepEqual([forIt.filter((text) => asksByName(text, mine)?.uid !== 'mia/dots'), forThem.filter((text) => asksByName(text, mine))], [[], []]);
  assert.deepEqual([asksByName('  Dots 帮我问一下大家', mine).words, asksByName('dots ask Leo', mine).words, asksByName('dots ask Leo', ['mia/muse'])], ['帮我问一下大家', 'ask Leo', null]);
});

test('a goal that names some of a group: whom it wants asked, and whom it keeps out', () => {
  const zh = [['leo', '阿乐'], ['sora', '苏苏'], ['ava', '小雅']], en = [['leo', 'Leo Martin'], ['sora', 'Sora Kim'], ['ava', 'Ava Chen'], ['will', 'Will Ode']];
  for (const [text, asked] of [['问问阿乐和苏苏周六有没有空', ['leo', 'sora']], ['帮我约小雅这周吃个饭', ['ava']], ['和 @小雅 约个时间', ['ava']], ['问一下阿乐、苏苏几点能装货', ['leo', 'sora']],
    ['别告诉小雅，问问大家送她什么', ['leo', 'sora']], ['瞒着小雅问下阿乐', ['leo']], ['除了小雅都问一下', ['leo', 'sora']], ['先不告诉小雅和苏苏', ['leo']], ['要不要问小雅？', ['ava']],
    // Everybody, all of them by name, or somebody it is only about.
    ['我先睡了，周六谁带什么、几点到，帮我问齐', []], ['问阿乐、苏苏、小雅几点到', []], ['问问大家小雅生日送什么', []], ['问问苏苏的蜡烛多少钱', []], ['谁能去接小雅', []]]) assert.deepEqual(goalAsks(text, zh), asked, text);
  for (const [text, asked] of [['ask Leo and Sora when they can load', ['leo', 'sora']], ['ask leo, sora', ['leo', 'sora']], ["Don't tell Ava, ask what she would like", ['leo', 'sora', 'will']], ['ask everyone but Ava what to give her', ['leo', 'sora', 'will']],
    ['find an evening for dinner with Ava this week', ['ava']], ['Ask who brings what and when we meet', []], ['ask when they will come', []], ["ask everybody about Leo's car", []], ['Avalon is closed, tell everybody', []]]) assert.deepEqual(goalAsks(text, en), asked, text);
});

test('a line of one letter over and over is read as fast as any other', () => {
  const at = performance.now();
  for (const letter of ['啊', '嗯', '@a', 'hi', 'um', '哈', 'ha', '好', '？']) for (const end of ['', '好看', 'x', '？']) isAnswer({ text: letter.repeat(2000) + end }, '周六谁带什么？');
  assert.ok(performance.now() - at < 2000);
});

test('my question to all is known again as I put it to one of them in my own way, and another matter is not taken for it', () => {
  for (const [question, same, other] of [['周六谁带什么？', ['周六谁带什么？', '周六你带什么呀', '小雅 周六你带啥', '你带什么'], ['今晚吃啥', '周六一起吃饭吗', '周六你来吗', '在吗']], ['周日几点集合？', ['周日几点集合呀', '你周日几点能到集合点'], ['周日一起看电影吗', '几点睡的']],
    ['Who brings what on Saturday?', ['What do you bring on Saturday?', 'hey, Saturday: what are you bringing?'], ['are you free on Saturday?', 'What is for dinner?', 'who won?']]]) {
    assert.deepEqual([same.filter((v) => !asksTheSame(question, v)), other.filter((v) => asksTheSame(question, v))], [[], []], question);
  }
});

test('a line is read without the names it is addressed to, and one made of names is read as fast as any other', () => {
  for (const [line, rest] of [['@米粒 @苏苏 哪天有空', '哪天有空'], ['周六谁来？ @米粒，@苏苏', '周六谁来？'], ['@Leo, does Friday suit you?', 'does Friday suit you?'], ['周六', '周六']]) assert.equal(withoutNames(line), rest, line);
  const at = performance.now();
  for (const names of ['@a', ',@a', ' @a，', '@@']) for (const end of ['', ' x', '？']) withoutNames(`hello ${names.repeat(1000)}${end}`);
  assert.ok(performance.now() - at < 1000);
});

test('what a friend confides in me is not put before my agent by itself', () => {
  const { told, missed, harmless, taken } = JSON.parse(readFileSync(new URL('./fixtures/confides.json', import.meta.url), 'utf8')), heard = (lines) => lines.filter(confides);
  assert.deepEqual([heard(told), heard(missed), heard(harmless), heard(taken)], [told, [], [], taken]);
  for (const text of ['我跟他分手了', '他们在闹离婚', '昨天又吵架了，睡不着', '好难受 想哭', '我怀孕了，先别告诉别人', '我爸住院了', '外婆去世了', '这事我只跟你说', '能不能借我点钱', '借我五千行吗',
    'We broke up last night', "They're getting a divorce", "I can’t sleep", "She's in hospital", 'Grandpa died', "don't tell anyone, ok?", 'just between us', 'could you lend me 200?']) assert.equal(confides(text), true, text);
  for (const text of ['周六谁带什么？', '下班一起走吗', '买到了 好吃哭了😭', '贴纸画好了！想当面给你看', '桌子能借到吗', '卖得完吗哈哈哈', '告诉我几点到', 'which day can you come?', 'can you bring the lamp?', 'tell me when you are there', 'I will be up at nine']) assert.equal(confides(text), false, text);
});

test('what comes along when I turn to my agent is a line that asks me something, and nothing I am told in confidence', () => {
  let n = 0;
  const line = (senderId, text, minutes, more) => ({ id: String(++n), senderId, text, createdAt: new Date(Date.parse('2026-12-24T20:00:00Z') + minutes * 6e4).toISOString(), ...more }), found = (said, alone = true) => { const f = questionToMe(said, 'mia', alone); return f && [f.asks.text, f.confided]; };
  // Good night of the evening before is no question; one asked before the last word still is.
  assert.equal(found([line('mia', '到家了', 0), line('ava', '好呀 早点睡', 1)]), null);
  assert.deepEqual(found([line('mia', '到家了', 0), line('ava', '你周四有空吗', 1), line('ava', '想给你看贴纸', 2)]), ['你周四有空吗', false]);
  assert.equal(found([line('ava', '你周四有空吗', 1), line('mia/dots', '帮米粒问一下：下午三点行吗？', 2)]), null, 'something came from my side');
  // In a group only what asks me by name.
  assert.equal(found([line('leo', '周六谁带灯？', 0), line('leo', '@mia 看这个', 1, { mentions: ['mia'] })], false), null);
  assert.deepEqual(found([line('leo/muse', '@mia 哪天有空', 0, { mentions: ['mia'] }), line('sora', '周六几点？', 1)], false), ['@mia 哪天有空', false]);
  // Around the question, before it or after; not what they told me an hour ago.
  for (const said of [[line('ava', '我跟他分手了', 0), line('ava', '你今晚在吗？', 3)], [line('ava', '你今晚在吗？', 0), line('ava', '我爸住院了', 1)]]) assert.deepEqual(found(said), ['你今晚在吗？', true]);
  assert.deepEqual(found([line('ava', '昨天又吵架了', -60), line('ava', '你今晚在吗？', 0)]), ['你今晚在吗？', false]);
});

// Three made-up chats of four days, with what is to come along at 64 moments; the lines were judged by product, not by these patterns.
test('my open question is the last one I asked the group, with who has yet to write', () => {
  const { me, people, asks, asksNot, answers, answersNot, asksBack, chats, looks } = JSON.parse(readFileSync(new URL('./fixtures/open-question.json', import.meta.url), 'utf8'));
  assert.deepEqual([asks.filter((text) => !asksSomething(text)), asksNot.filter(asksSomething)], [[], []]);
  const missingAfter = (text, _, __, question = '谁带什么？') => silentSince([{ id: 'q', senderId: 'mia', text: question }, { id: 'r', senderId: 'ava', text }], 'q', ['ava']).length;
  assert.deepEqual([answers.filter(missingAfter), answersNot.filter((text) => !missingAfter(text))], [[], []]);
  // A line that only asks something back is none; one that answers in a question is.
  for (const [question, none, some] of asksBack) assert.deepEqual([none.filter((text) => !missingAfter(text, 0, 0, question)), some.filter((text) => missingAfter(text, 0, 0, question))], [[], []], question);
  for (const [question, missing] of [['周六十点行吗', 0], ['十点行不行？', 0], ['Saturday at ten, ok?', 0], ['Can we meet at ten?', 0], ['周六谁带什么', 1], ['who can bring a lamp?', 1]]) assert.equal(missingAfter('👌🏻', 0, 0, question), missing, question);
  for (const { chat, now, clock, brings, missing } of looks) {
    const said = chats[chat].filter((m) => m.at <= now).map((m, i) => ({ id: String(i), senderId: m.who, createdAt: new Date(m.at * 6e4).toISOString(), text: m.kind === 'text' ? m.text : '', attachments: ['text', 'sticker'].includes(m.kind) ? [] : [{ type: 'audio/webm' }], mentions: people.filter((uid) => m.text.includes(`@${uid}`)) }));
    const q = openQuestion(said, me, people, { now: now * 6e4 });
    assert.deepEqual(q?.missing.length ? [q.lines.map((m) => m.text), q.missing] : [null, []], [brings, missing], `${chat} ${clock}`);
  }
  // A line of somebody's agent is theirs, one by mine is not my question, what asks nothing is none, and an older one of mine counts once I point at it.
  const line = (id, senderId, text, more) => ({ id, senderId, text, createdAt: `2027-01-04T10:0${id}:00.000Z`, ...more }), now = Date.parse('2027-01-04T10:09:00.000Z');
  const said = [line('1', 'mia', 'Bring what you like'), line('2', 'mia', 'Who drives?', { mentions: ['leo', 'ava'] }), line('3', 'leo/muse', 'Leo drives.'), line('4', 'mia/dots', 'Which day?'), line('5', 'mia', 'who said this?', { forwardedFrom: { senderId: 'ava' } })];
  const at = (id, all = said) => { const q = openQuestion(all, 'mia', ['ava', 'leo', 'sora'], { id, now }); return q && [q.lines.map((m) => m.id), q.asked, q.missing]; };
  assert.deepEqual([at(), at('2', [...said, line('6', 'mia', 'And when?')]), at('1'), at('3'), at(undefined, said.slice(2))], [[['2'], ['ava', 'leo'], ['ava']], [['2'], ['ava', 'leo'], ['ava']], null, null, null]);
});

test('the row for notifications and sounds says off only where both are', () => {
  assert.deepEqual([[true, true], [true, false], [false, true], [false, false], [undefined, false]].map((v) => eitherOn(...v)), ['On', 'On', 'On', 'Off', 'Off']);
});

test('a voice message is as long as its name says, in seconds as one reads them, and its bubble grows with it', () => {
  const long = (name, type = 'audio/webm') => voiceSeconds({ name, type });
  assert.deepEqual([long('Voice message 0:05.webm'), long('语音消息 01:35.mp4', 'audio/mp4'), long('Voice message 0:00.webm')], [5, 95, 1]);
  // A song or a film somebody chose has no length in its name, and a photo is none.
  assert.deepEqual([long('song.mp3', 'audio/mpeg'), long('take 2.wav'), long('0:75.webm'), long('Voice message 0:05.webm', 'video/webm'), long(undefined)], [0, 0, 0, 0, 0]);
  assert.deepEqual([1, 59, 60, 95, 300].map(shortLength), ['1"', '59"', `1'00"`, `1'35"`, `5'00"`]);
  const widths = [1, 2, 5, 15, 60, 120, 300, 9999].map(voiceWidth);
  assert.deepEqual([widths[0], widths.at(-2), widths.at(-1)], [76, 200, 200]);
  assert.ok(widths.slice(1, -1).every((w, i) => w > widths[i]), String(widths));
});

test('the red number leaves out what I muted or hid, and on the way back the chat I am in', () => {
  const chats = [{ id: 'stall', unread: 3 }, { id: 'ski', unread: 40, muted: true }, { id: 'old', unread: 5, archived: true }, { id: 'ava', unread: 2 }, { id: 'nina' }];
  assert.deepEqual([unreadIn(chats), unreadIn(chats, 'stall'), unreadIn(chats, 'ski'), unreadIn([])], [5, 2, 5, 0]);
});

test('a plan keeps the clock it was agreed by, and only whoever has another one reads its zone', () => {
  const at = Date.parse('2027-01-08T19:00:00+08:00');
  assert.deepEqual([-480, 0, 210, -345].map((offset) => onClock(at, offset)), ['2027-01-08T19:00:00+08:00', '2027-01-08T11:00:00+00:00', '2027-01-08T07:30:00-03:30', '2027-01-08T16:45:00+05:45']);
  for (const offset of [-480, 0, 210, -345]) assert.equal(Date.parse(onClock(at, offset)), at);
  assert.equal(onMyClock(onClock(at)), true); // on this machine's clock, whichever it is
  // The same hour in Shanghai and Singapore needs no zone; in Tokyo it does, and one that came in UTC does everywhere, as nobody said by whose clock.
  assert.deepEqual([['2027-01-08T19:00:00+08:00', -480], ['2027-01-08T19:00:00+08:00', -540], ['2027-01-08T11:00:00.000Z', -480], ['2027-01-08T11:00:00.000Z', 0], ['2027-01-08T11:00:00+00:00', 0]].map((v) => onMyClock(...v)), [true, false, false, false, true]);
});

test('a title that has the hour of my own clock is known, and one that has another is not', () => {
  const at = (h, m = 0) => new Date(2026, 11, 30, h, m).toISOString();
  for (const [title, due] of [['周三 18:00 在阿乐家试摆一次', at(18)], ['Wednesday 18:00, trying the stall out', at(18)], ['Wednesday, 6 pm', at(18)], ['Wed 06:00\u202fPM', at(18)], ['周六 9:00 出发', at(9)], ['Sat 09:00 AM', at(9)], ['周五 18:30 吃饭', at(18, 30)],
    ['周四下午三点，看贴纸', at(15)], ['周四三点看贴纸', at(15)], ['下午三点半见', at(15, 30)], ['周三下午六点试摆', at(18)], ['明晚七点吃饭', at(19)], ['中午十二点', at(12)], ['十一点见', at(11)], ['Thursday at three, seeing the stickers', at(15)]]) assert.equal(saysHour(title, due), true, title);
  for (const [title, due] of [['周四 19:00 视频碰一下', at(11)], ['周三 18:30 试摆', at(18)], ['周四下午三点', at(3)], ['下午三点半见', at(15)], ['三点十分', at(15)], ['二三点吧', at(15)], ['七点吃饭', at(19)], ['晚上七点吃饭', at(7)], ['晚上三点', at(15)], ['十一点见', at(13)], ['at three thirty', at(15)], ['at seven', at(19)], ['周三 19:00 出发', at(9)], ['Sat 9:00 pm', at(9)], ['周六晚上 9:00', at(9)], ['周三试摆', at(18)]]) assert.equal(saysHour(title, due), false, title);
});

test('what I have heard stays heard, however much I listen to, and what I have not stays new', () => {
  const at = (minute) => ({ createdAt: new Date(Date.UTC(2027, 0, 4, 10, minute)).toISOString() });
  let heard = { from: at(0).createdAt, at: [] };
  assert.deepEqual([-1, 0, 1].map((minute) => wasHeard(heard, at(minute))), [true, true, false]); // from before I was in on this device
  // One left alone among two hundred stays new; far behind three hundred others it is given up, and none of those I heard comes back.
  for (let minute = 1; minute <= 700; minute += 1) {
    if (minute !== 5) heard = nowHeard(heard, at(minute));
    if (minute === 200) assert.deepEqual([wasHeard(heard, at(1)), wasHeard(heard, at(5)), wasHeard(heard, at(201))], [true, false, false]);
  }
  assert.ok(heard.at.length === 300 && Array.from({ length: 700 }, (_, i) => at(i + 1)).every((m) => wasHeard(heard, m)));
  assert.equal(wasHeard(heard, at(701)), false);
});

test('a question of mine that stands in the box is what I want asked, and one about a friend\'s words needs them', () => {
  for (const text of ['周六谁带什么？', '几点集合', '大家周六几点到', '这周六有空吗', '这次谁开车', '你们几点回来？', '帮我问问大家周六几点到', '问问大家周六带什么', 'ask everyone what they bring', 'Who brings what on Saturday?', 'What time do we meet this Saturday?', 'can you all make Friday?']) assert.equal(asksOthers(text), true, text);
  for (const text of ['这是什么意思？', '怎么回？', '怎么说好？', '帮我想想怎么回', '他说的是什么？', '这个行吗', '那是哪天？', '帮我回一下', '问问大家这个行不行', 'What does this mean?', 'How do I answer that?', 'should I say yes?', '跟她说我周三来不了', '周二晚上或周三五点后', '']) assert.equal(asksOthers(text), false, text);
});

test('a yes and nothing else is known however it is said, and one that says more is not', () => {
  for (const text of ['可以', '可以的', '可以呀！', '可以可以', '行吧', '好嘞', '嗯', '嗯嗯。', '对', '是的', '没问题', '挺好的', '就这样吧', '就这么定了', '发吧', '好的，发吧', '👍🏻', 'OK', 'Yes.', 'yes please', 'yep', 'sounds good', 'works for me', 'ok, send it']) assert.equal(justYes(text), true, text);
  for (const text of ['', '可以吗', '可以？', '不可以', '不行', '可以晚一点吗', '可以7点', '好，八点', '好的，改成八点', '嗯，加上椅子', '行程改一下', '发给谁', 'ok?', 'not ok', 'ok but later', 'fine, at eight', 'yesterday', 'Send it to Sora too', `${'嗯'.repeat(499)}呢`]) assert.equal(justYes(text), false, text);
});

test('the head of a sheet is parted where it pauses, each stretch with its mark, and says the same', () => {
  const parts = (text) => [...headMarkup(text).matchAll(/<span class="breath">(.*?)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(parts('周四六点在阿乐家试摆，灯、桌布苏苏带！'), ['周四六点在阿乐家试摆，', '灯、', '桌布苏苏带！']);
  // One that never pauses, a comma in Latin letters, which breaks after a space anyway, a mention, and what would be markup.
  assert.deepEqual(parts('Dinner on Friday, at the usual place'), ['Dinner on Friday, at the usual place']);
  assert.deepEqual(parts('@苏苏，<b>灯'), ['<bdi class="mention">@苏苏</bdi>，', '&lt;b&gt;灯']);
});

test('in what runs on, the name of a button stays together, and so do a few words behind the last comma', () => {
  for (const [text, kept] of [['还差苏苏、小雅，今晚 10 点告诉你', ['今晚 10 点告诉你']], ['不行就点“换个时间”', ['“换个时间”']], ['点“开始”，等几秒，合适就点“可以”。', ['“开始”，', '“可以”。']], ['tap “Start”, then <b>', ['“Start”,']], ['dots 在和阿乐的 Agent 商量', []], ['好的，等阿乐、苏苏和小雅都看过了再告诉你一声', []]]) {
    const html = wholeWords(text);
    assert.deepEqual([[...html.matchAll(/<span class="breath">(.*?)<\/span>/g)].map((m) => m[1]), html.replace(/<\/?span[^>]*>/g, '')], [kept, text.replace('<b>', '&lt;b&gt;')]);
  }
});
