// node board.mjs: writes board.html and photographs it. The faces are the photos in ../../../../people, or those of this folder's stand-ins.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const P = { chat: '<path d="M12 4a8.5 8 0 0 0-7.3 12.1L3.5 20l4.1-1.15A8.5 8 0 1 0 12 4Z"/>', me: '<circle cx="12" cy="8" r="4.2"/><path d="M4 20c.6-4 3.6-6 8-6s7.4 2 8 6"/>',
  book: '<circle cx="9.5" cy="8" r="4"/><path d="M2.5 20c.5-4 3-6 7-6 2.300 0 4.100.7 5.300 2M17 9h4.500M17 13h4.500M18.500 17h3"/>', plus: '<circle cx="12" cy="12" r="9.200"/><path d="M12 7.500v9M7.500 12h9"/>', search: '<circle cx="11" cy="11" r="6.500"/><path d="m20 20-4.300-4.300"/>',
  back: '<path d="m15 19-7-7 7-7"/>', more: '<circle cx="5" cy="12" r="1.100" fill="currentColor"/><circle cx="12" cy="12" r="1.100" fill="currentColor"/><circle cx="19" cy="12" r="1.100" fill="currentColor"/>', next: '<path d="m9 5 7 7-7 7"/>', down: '<path d="m6 9 6 6 6-6"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  agent: '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="M9.500 10.700v2.600M14.500 10.700v2.600"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>',
  mute: '<path d="M11 5 6 9H3v6h3l5 4ZM22 9.500l-5 5M17 9.500l5 5"/>', photo: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><circle cx="8.500" cy="10" r="1.600"/><path d="m4 17.500 5-4.500 3.500 3 3.500-4 5 5"/>', file: '<path d="M3 7.500A1.500 1.500 0 0 1 4.500 6h4.600l2 2.300h8.400A1.500 1.500 0 0 1 21 9.800v7.700a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500Z"/>',
  phone: '<path d="M21 16.500v2.700a1.800 1.800 0 0 1-2 1.800A17.500 17.500 0 0 1 3 5a1.800 1.800 0 0 1 1.800-2h2.700a1.800 1.800 0 0 1 1.800 1.500c.1.900.3 1.700.6 2.500a1.800 1.800 0 0 1-.4 1.900L8.300 10a14 14 0 0 0 5.700 5.700l1.100-1.200a1.800 1.800 0 0 1 1.900-.4c.8.300 1.600.5 2.500.6a1.800 1.800 0 0 1 1.500 1.800Z"/>', video: '<rect x="3" y="6" width="12.500" height="12" rx="2.500"/><path d="m15.500 10.500 5.500-3v9l-5.500-3"/>',
  meet: '<rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M8 3v4M16 3v4M3.500 10h17M8.700 15l2.300 2.200 4.400-4.400"/>', knock: '<path d="M4 12.500a7.500 7.500 0 1 1 3.300 6.200L4 20l.9-3.300A7.400 7.400 0 0 1 4 12.500Z"/><path d="M15.500 9.500 11 14M11 10.500V14h3.500"/>',
  bell: '<path d="M18 9a6 6 0 0 0-12 0c0 6.500-2.500 7-2.500 8.500h17C20.500 16 18 15.500 18 9ZM10 20.500h4"/>', globe: '<circle cx="12" cy="12" r="8.800"/><path d="M3.200 12h17.600M12 3.200c5 5.300 5 12.300 0 17.600M12 3.200c-5 5.300-5 12.300 0 17.600"/>', check: '<path d="m5.5 12.5 4 4 9-9.500"/>', double: '<path d="m2.500 12.500 4 4 8.500-9.500M11 15.500l1 1 9-9.500"/>',
  lock: '<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500"/>' };
const i = (n, w = 1.6, more = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}>${P[n]}</svg>`;
const PEOPLE = '/tmp/claude-0/s/884533163139/scratchpad/people/', photo = (n) => (existsSync(`${PEOPLE}${n}.jpg`) ? `../../../../people/${n}.jpg` : `../../portraits-drawn/${n}.svg`);
const img = (n) => `<img src="${photo(n)}" alt="">`, dot = (n) => (n ? `<b class="dot">${n}</b>` : '');
const face = (n, news) => `<span class="face"><span class="avatar">${img(n)}</span>${dot(news)}</span>`;
const group = (who, news) => `<span class="face"><span class="avatar is-group${who.length > 4 ? ' of-many' : ''}">${who.map(img).join('')}</span>${dot(news)}</span>`;
const bar = `<div style="display:flex;flex:none;align-items:center;justify-content:space-between;height:47px;padding:8px 30px 0 42px;font-size:16px;font-weight:600"><span>16:24</span><svg style="width:68px;height:14px" viewBox="0 0 68 14" fill="currentColor"><rect y="8" width="3" height="5" rx="1"/><rect x="5" y="5.500" width="3" height="7.500" rx="1"/><rect x="10" y="3" width="3" height="10" rx="1"/><rect x="15" y="0" width="3" height="13" rx="1"/><path d="M30.500 2.300c2.400 0 4.600.9 6.200 2.500l-1.400 1.500a6.900 6.900 0 0 0-9.600 0l-1.400-1.500a8.800 8.800 0 0 1 6.200-2.500Zm0 4.100c1.300 0 2.500.5 3.400 1.300L30.500 11.500l-3.400-3.800c.9-.8 2.100-1.300 3.400-1.300Z"/><rect x="43.500" y=".5" width="20" height="12" rx="3.500" fill="none" stroke="currentColor" opacity=".5"/><rect x="45.200" y="2.200" width="13" height="8.600" rx="2"/><rect x="65" y="4.500" width="1.600" height="4" rx=".8" opacity=".5"/></svg></div>`;
const home = '<span style="position:absolute;bottom:8px;left:50%;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:#181a19"></span>';
const row = (pic, name, time, text, more = '') => `<div class="conversation-row">${pic}<div class="copy"><p><b>${name}</b><time>${time}</time></p><p><b>${text}</b>${more}</p></div></div>`;
const tabs = (at) => `<nav class="tabs">${[['chat', '聊天', 5], ['book', '通讯录'], ['me', '我']].map(([ic, w, n], k) => `<span class="${k === at ? 'is-here' : ''}">${i(ic, 1.5)}${w}${dot(n)}</span>`).join('')}</nav>`;
const ticks = (all) => `<button class="ticks">${i(all ? 'double' : 'check', 1.5)}</button>`;
const msg = (who, name, body, { mark, bare, mine, tick, author = true } = {}) => `<div class="message-row${mine ? ' is-outgoing' : ''}${mark ? ' from-agent' : ''}">${face(who)}<div class="message-body">${(author && !mine) || mark ? `<div class="message-author">${mine ? '' : `<span>${name}</span>`}${mark ? `<span class="mark">AI · ${mark}</span>` : ''}</div>` : ''}${bare ? body : `<div class="message-bubble">${body}</div>`}</div>${tick ? ticks(tick === 2) : ''}</div>`;
const slip = (title, lines, foot) => `<div class="slip"><div><h2>${title}</h2>${lines.map((l) => `<p>${l}</p>`).join('')}</div><footer>${foot}</footer></div>`;
const head = (name, n, back) => `<header class="head"><button class="back">${i('back', 1.9)}<small>${back}</small></button><h1>${name}${n ? `(${n})` : ''}${i('agent', 1.8)}</h1><button>${i('more')}</button></header>`;
const composer = `<div class="composer">${i('mic', 1.5)}<span class="field"></span>${i('agent', 1.5)}${i('plus', 1.5)}</div>`;

const list = `${bar}<header class="head"><h1>聊天</h1><button>${i('plus')}</button></header><div class="search">${i('search', 1.8)}搜索</div><div class="rows">
${row(group(['ava', 'sora', 'leo', 'mia'], 1), '摆摊小分队', '16:22', '<em>[等你点头]</em> 周三 18:00 在阿乐家试摆一次')}
${row(face('ava', 2), '小雅', '15:44', '想当面给你看 半小时就行 这周哪天有空？')}
${row(face('nina'), '娜娜', '13:21', '哪有😂')}
${row(face('leo', 2), '阿乐', '昨天 23:43', '好 那我先排别的 晚安')}
${row(group(['ava', 'sora', 'leo', 'noah', 'mia']), '娜娜生日（嘘）', '星期一', '我嘴很严的！！')}
${row(group(['mia', 'sora', 'leo', 'ava']), '周末滑雪', '星期日', '苏苏: 我带嘴', i('mute', 1.6))}
</div>${tabs(0)}${home}`;
const at = (name) => `<span class="mention">@${name}</span>`;
const stall = (from) => ['<p class="moment">11:14</p>', msg('sora', '苏苏', '<img class="photo" src="candles.jpg" alt="">', { bare: true }), msg('sora', '苏苏', '30 个 手都烫了', { author: false }),
  msg('leo', '阿乐', '卖得完吗哈哈哈'), msg('sora', '苏苏', '卖不完你包圆'), '<p class="moment">16:04</p>',
  msg('leo', '阿乐', `阿乐想在周六出摊前，和 ${at('米粒')} ${at('苏苏')} 先试摆一次，一小时就够。哪天方便？`, { mark: 'muse' }),
  msg('leo', '阿乐', slip('周三 18:00 在阿乐家试摆一次', ['苏苏（AI）：苏苏周三六点以后可以。', '阿乐（AI）：来阿乐家吧，客厅摆得下。'], '<button>不合适</button><button>可以</button>'), { bare: true, author: false })].slice(from).join('');
const chat = `${bar}${head('摆摊小分队', 4, 4)}<div class="message-flow">${stall(0)}</div><div class="composer-wrap">${composer}</div>${home}`;
const panel = `${bar}${head('摆摊小分队', 4, 4)}<div class="message-flow">${stall(3)}</div><div class="composer-wrap">${composer}<div class="panel">${[['photo', '照片'], ['file', '文件'], ['phone', '语音通话'], ['video', '视频通话'], ['meet', '约一下']].map(([ic, w]) => `<span><i>${i(ic, 1.4)}</i>${w}</span>`).join('')}</div></div>${home}`;
const two = { author: false };
const goal = `${bar}${head('小雅', 0, 3)}<div class="message-flow"><p class="moment">星期一 15:14</p>${msg('ava', '', '你说的那家面包店在哪', two)}${msg('mia', '', '地铁口出来右转 门口有棵大树', { mine: true, tick: 2 })}${msg('ava', '', '买到了 好吃哭了😭', two)}<p class="moment">15:43</p>${msg('ava', '', '<img class="photo" src="sticker.jpg" alt="">', { bare: true, author: false })}${msg('ava', '', '贴纸画好了！', two)}${msg('ava', '', '想当面给你看 半小时就行 这周哪天有空？', two)}</div>
<div class="composer-wrap"><div class="goal"><div class="to">${i('agent', 1.6)}<span>交给</span><b>dots${i('down', 2)}</b><button>${i('x', 1.6)}</button></div><div class="line"><span class="field">想怎么办？不写也行</span><button class="go">开始</button></div>
<div class="about"><span>小雅：想当面给你看 半小时就行 这周哪天有空？</span>${i('x', 1.8)}</div><div class="ready"><button>帮我起草回复</button><button>跟上新消息</button><button>翻译</button></div></div></div>${home}`;
const cell = (ic, color, word, value = '') => `<div class="cell">${i(ic, 1.6, `style="color:${color}"`)}<div><span>${word}</span><small>${value}</small>${i('next', 1.8, 'class="next"')}</div></div>`;
const me = `<div style="background:var(--surface)">${bar}</div><div class="me-top">${face('mia')}<div><h1>米粒</h1><p>好好吃饭</p></div>${i('next', 1.8, 'class="next"')}</div>
<div class="cells">${cell('agent', '#0a8a5c', '我的 Agent', 'dots 在线')}${cell('knock', '#c9761a', '别人的 Agent 找我时', '我自己回')}</div>
<div class="cells">${cell('bell', '#cf4a3f', '通知和声音', '开着')}${cell('globe', '#3474b8', '语言和外观')}</div>
<div class="cells">${cell('lock', '#5d6f8f', '隐私与账号')}</div><div style="flex:1"></div>${tabs(2)}${home}`;
const readers = `<div class="veil"></div><section class="sheet"><header><h2>看过</h2><button>${i('x', 1.6)}</button></header>
<div class="reader">${face('leo')}<span>阿乐</span></div><div class="reader">${face('sora')}<span>苏苏</span></div><p>他们的 Agent</p>
<div class="reader"><span class="face">${i('agent', 1.5)}</span><span>muse（阿乐的 Agent）</span></div><div class="reader"><span class="face">${i('agent', 1.5)}</span><span>kit（苏苏的 Agent）</span></div></section>`;
const seen = `${bar}${head('摆摊小分队', 4, 4)}<div class="message-flow" style="justify-content:flex-start"><p class="moment">昨天 14:26</p>${msg('leo', '阿乐', '摊位批下来了！！12 号 靠门口')}${msg('sora', '苏苏', '啊啊啊太好了')}${msg('ava', '小雅', '完了 我贴纸还没画完')}${msg('mia', '', '桌布我有 白的那块', { mine: true, tick: 1 })}</div>${readers}${home}`;
const screens = [['聊天', '照片当头像，群头像是大家的头像拼的', list], ['群里', '白底是本人写的；细线、写着“AI”的，是 Agent 写的', chat], ['点 ＋', '照片、通话、约一下都收在这里', panel], ['点 Agent', '说一声想办成什么，它才开始', goal], ['我', '我的 Agent 一行，别人的 Agent 找我一行', me], ['点 ✓', '自己发的消息旁边有个小勾：✓ 送到了，✓✓ 都看过了。点一下，看谁看过，还有哪些 Agent 看过', seen]];
await writeFile('board.html', `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>更轻的样子</title><link rel="stylesheet" href="../../fonts/package/index.css"><link rel="stylesheet" href="light.css"><style>
body { position: relative; display: flex; gap: 44px; width: max-content; padding: 44px 48px 56px; background: #d9ddda; font-family: var(--font); }
figure { width: 390px; } figcaption { height: 84px; } figcaption b { display: block; font-size: 22px; font-weight: 500; } figcaption span { color: #4c504e; font-size: 15px; line-height: 1.4; }
.screen { border-radius: 42px; box-shadow: 0 18px 50px rgb(0 0 0 / 16%); }</style></head><body>${screens.map(([a, b, s]) => `<figure><figcaption><b>${a}</b><span>${b}</span></figcaption><div class="screen">${s}</div></figure>`).join('')}<p style="position:absolute;bottom:18px;left:48px;color:#5c605e;font-size:12px">照片来自 Flickr，CC BY 2.0：头像见 people/CREDITS.md；蜡烛 “tea lights” 和画 “#zentangle #flower” 见同目录 CREDITS.txt。截图里的人都是虚构的。</p></body></html>`);
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 2664, height: 1028 }, deviceScaleFactor: 2 });
await p.goto(`file://${fileURLToPath(new URL('board.html', import.meta.url))}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
await p.screenshot({ path: 'board.png', fullPage: true });
const all = await p.$$('.screen'); for (let k = 0; k < all.length; k++) await all[k].screenshot({ path: `screen-${k + 1}.png` });
await b.close();
