import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asksFor, calling, goes, mayAnswer } from '../public/answers.js';

const { lines, more } = JSON.parse(readFileSync(new URL('./fixtures/plain-answers.json', import.meta.url), 'utf8')), SUNDAY = '帮米粒问一下：周日，行吗？';

test('only what is plainly an answer goes to the agent that asked; what may be one its person is asked about, and nothing else', () => {
  for (const { question, ...is } of lines) for (const [want, said] of Object.entries(is)) assert.deepEqual(said.filter((line) => (goes(question, line) ? 'goes' : mayAnswer(question, line) ? 'asked' : 'left') !== want), [], `${question} ${want}`);
  // To a question whose answers no words tell, only the first line after it.
  for (const [line, asked] of [['草莓的', true], ['我想想', false], ['早啊', false], ['你吃饭了吗', false]]) assert.deepEqual([true, false].map((first) => mayAnswer('帮米粒问一下：蛋糕要什么口味？', line, first)), [asked, asked && null], line); // null: nobody can place it
  for (const { question, goes: yes, stays } of more) assert.deepEqual([yes.filter((line) => !goes(question, line)), stays.filter((line) => goes(question, line))], [[], []], question);
});

test('which questions of an agent ask for a day or an hour, for who brings what, or for a yes or a no; to any other nothing goes by itself', () => {
  for (const [kind, ...questions] of [
    ['when', '周四晚上六点以后试摆，哪个点行？', '出摊前先来阿乐家试摆一次？一小时就够，@米粒 @苏苏 哪天有空', '什么时间方便？', '周四和周五哪个更合适？', '周四还是周五？', '搬桌子是周六上午方便，还是周日上午？', '谁有空周六来帮忙？', '有没有人有空？', '周四下午三点可以？', '周日见面方便？', '周六大家能来吗？', '周五晚上聚餐，能来的说一声', 'what time suits you?', 'which works better, Thursday or Friday?', 'Sunday at three at the usual place?', 'can you make it on Sunday?', '米粒周日下午都有空，想约你见面看贴纸～你那天方便不？', '时间你定，你啥时候方便呀？📞', 'I would love dinner sometime this week. Any day work for you?', "I'm free any time Sunday afternoon. Want to come over?"],
    ['things', '出摊谁带什么？', '桌子谁带？', 'who can bring lamps?', 'what should Mia bring on Saturday?', '露营还缺灯和桌子，你们谁有呀？', '周六摆摊，大家有没有能带的东西？', 'we still need lamps and a table. Anyone got one to spare?'], ['yes', '能借推车吗？', '蛋糕订好了没？', 'may Mia use your ladder?', '你带伞不？', '今天要不要带伞呀？', '方便的话能顺路接一下米粒不？', 'should she bring an umbrella?', '你有没有带钥匙？', 'any chance you could give Mia a lift?'],
    [null, '谁有过敏？', '谁有意见？', '周六你们都干嘛？', '周六你打算干吗？', '周六吃火锅，还是烤肉？', '蛋糕要什么口味？', '贴纸要圆的还是方的？', '在哪里见？', '周六吃火锅还是烤肉？', '周六谁来？', 'where shall we meet on Sunday?', 'how many are you?'],
  ]) for (const question of questions) assert.equal(asksFor(`${/[a-z]{3}/i.test(question) ? 'Asking for Mia: ' : '帮米粒问一下：'}${question}`), kind, question);
  assert.equal(goes('帮米粒问一下：周四晚上六点以后试摆，哪个点行？', '七点吧'), true);
  // A bare 我有 is as bare as a yes: once 米粒 or somebody else has written it may be for that. And a day may be for what 米粒 asks since, however she asks it.
  for (const [question, line, text, own, is] of [['谁有折叠桌？', '我有', '我没带伞', { owner: true }, false], ['谁有折叠桌？', '我有', '我手机没电了', {}, false], ['谁有折叠桌？', '我有', '哈哈', {}, true], ['谁有折叠桌？', '我有', '我有两张折叠桌', {}, true],
    ['这周哪天有空？', '周六可以', '还是你周六陪我去医院？', { owner: true }, false], ['这周哪天有空？', '周六可以', '周六谁来？', {}, false], ['这周哪天有空？', '周六可以', '蛋糕要草莓的还是巧克力的？', {}, true]]) assert.equal(goes(`帮米粒问一下：${question}`, line, { since: [{ text, attachments: [], ...own }] }), is, text);
  for (const [question, yes, no] of [['帮米粒问一下：谁有折叠桌？', ['我有', '我家有', '有一个', '我有折叠桌'], ['我有肝炎', '没有吧']], ['Asking for Mia: does anyone have a tent?', ['I do', "I've got one"], ['I have a date']]]) assert.deepEqual([yes.filter((v) => !goes(question, v)), no.filter((v) => goes(question, v))], [[], []], question);
});

test('a number by itself is an hour where the question asks for nothing but the hour, and it is as bare as a yes', () => {
  const hour = ['帮米粒问一下：周六几点集合？', 'Asking for Mia: what time on Friday?'], day = ['帮米粒问一下：哪天几点？', '帮米粒问一下：周几方便？', 'Asking for Mia: which day suits you?', 'Asking for Mia: when shall we meet?', '帮米粒问一下：几个人来？'], says = ['7', '7吧', '大概7', '19', 'Seven', 'seven maybe', '7ish', 'half seven'];
  for (const question of hour) assert.deepEqual([says.filter((v) => !goes(question, v)), ['1', '30', '7个', '7 people', 'seven?', '7 or 8', 'seven dwarfs'].filter((v) => goes(question, v))], [[], []], question);
  for (const question of day) assert.deepEqual(says.filter((v) => goes(question, v)), [], question);
  const after = (line, text) => goes(hour[0], line, { since: [{ text }] });
  assert.deepEqual([after('7', '几个人来？'), after('7', '哈哈'), after('七点', '几个人来？')], [false, true, true]);
});

test('what others have written since decides too: a bare yes may be for any of it, a day only for a question that it would answer as well; and what is said to somebody else goes to no agent', () => {
  const after = (line, ...since) => goes(SUNDAY, line, { since: since.map((text) => (text === '[photo]' ? { text: '', attachments: [{}] } : { text })) });
  for (const since of [[], ['哈哈哈'], ['周四可以'], ['可以呀', '😂']]) assert.deepEqual([after('好', ...since), after('周六可以', ...since)], [true, true], since.join());
  for (const since of [['我先去洗澡了'], ['[photo]'], ['周四可以', '你们看这个']]) assert.deepEqual([after('好', ...since), after('👌', ...since), after('周六可以', ...since)], [false, false, true], since.join());
  assert.deepEqual([after('周六可以', '周六去爬山吗？'), after('周六可以', '你吃饭了吗？'), goes('帮米粒问一下：出摊谁带什么？', '我带灯', { since: [{ text: '露营谁带什么？' }] })], [false, true, false]);
  // Whoever sent the agent answers no question of it: what they write is for the friend, and a yes after it for them.
  assert.deepEqual([goes(SUNDAY, '好', { since: [{ text: '那就周日' }] }), goes(SUNDAY, '好', { since: [{ text: '那就周日', owner: true }] })], [true, false]);
  // What they wrote themselves meanwhile holds a bare yes only where it asks for something else, or shows it. And right after an answer of theirs a number is an hour.
  const own = (line, ...since) => goes(SUNDAY, line, { since: since.map((text) => ({ text, own: true, ...(text === '[photo]' && { attachments: [{}] }) })) });
  assert.deepEqual([own('可以', '刚下班 累死'), own('可以', '我看看'), own('可以', '你吃饭了吗'), own('可以', '[photo]'), own('周六可以', '你吃饭了吗')], [true, true, false, false, true]);
  assert.deepEqual([goes('Asking for Mia: Sunday, all right?', 'six maybe'), goes('Asking for Mia: Sunday, all right?', 'six maybe', { soon: true })], [false, true]);
  const others = [calling(['小雅', 'Ava']), calling(['阿乐', 'Leo'])];
  for (const line of ['小雅，周日行吗', '周日行吗 小雅', '阿乐 周四可以', 'Leo, Sunday works', '我周日可以 小雅也行']) assert.equal(goes(SUNDAY, line, { others }), false, line);
});
