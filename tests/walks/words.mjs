// Every word a walk taps or looks for, once, in both languages: [中文, English]. They are the words of docs/CARD_AND_CHAT.md;
// when one changes there, it changes here. {name} and the like are filled in by say().
export const WORDS = {
  // people, chats and agents of the evening
  mia: ['米粒', 'Mia'], leo: ['阿乐', 'Leo'], sora: ['苏苏', 'Sora'], ava: ['小雅', 'Ava'],
  stall: ['摆摊小分队', 'Stall crew'], ski: ['周末滑雪', 'Ski weekend'],
  // the message box: mine, and the same box while it is for my agent
  box: [/^发[给到].+的消息$/, /^Message to /], forAgent: ['交给 {name}', 'For {name}'], send: ['发送', 'Send'], start: ['开始', 'Start'], askGroup: ['去问大家', 'Ask everyone'], writeIt: ['写好给我看', 'Write it for me'], goAsk: ['去问{name}', 'Ask {name}'], agent: ['让我的 Agent 来办', 'Let my agent do it'], typing: ['回到打字', 'Back to typing'],
  answerIt: ['回答 {name}', 'Answer {name}'], leaveOut: ['不带这条消息', 'Leave this message out'], searchAll: ['搜索聊天和消息', 'Search chats and messages'],
  // what stands at that box: the grey words of its empty field, a switch, and how it stands
  whatToDo: ['想让它办什么？', 'What should it do?'], howReply: ['想怎么回？', 'What should it say?'], anythingElse: ['还有别的要一起问吗？', 'Anything else to ask?'],
  lookedIn: ['{count} 分钟前来看过', 'Looked in {count} minutes ago'],
  right: ['对的', 'Right'], looksRight: ['提到你的那行，对吗？', 'Is the line about you right?'], lookItOver: ['等你看一眼', 'Look it over'], yetToLook: ['等{names}看一眼', '{names} has yet to look'], allReplied: ['都回了', 'Everyone has replied'],
  remindThem: ['提醒没回的人', 'Remind whoever has not answered'], whenTell: ['什么时候告诉你', 'When do you want the answers?'], whatMeans: ['这是什么意思', 'What does this mean?'],
  // while my agent's question to me waits: the field is its own by itself, and one for my friends says on its button who gets it
  yourAnswer: ['你的回答', 'Your answer'], toGroup: ['发到群里', 'To group'], toFriend: ['发给{name}', 'To {name}'], toChat: ['发到聊天', 'To chat'], alsoToAI: ['也发给{name}的 AI', "Also to {name}'s AI"], notToIt: ['不发给{name}的 AI', "Not to {name}'s AI"],
  // An agent sees only what it is given: where that stands.
  whoseAgent: ['{agent} 是{name}的 Agent，一个 AI 助手。', "{agent} is {name}'s agent, an AI assistant."], seesGiven: ['它看不到你们的聊天，只看得到交给它的。', 'It cannot see your chat, only what it is given.'],
  gaveIt: ['{name}交给它的', 'Given to it by {name}'], answeredIt: ['你回它的', 'Your answer to it'], sentToIt: ['你发给它的', 'Sent to it by you'], hasOne: ['{name}有自己的 AI 助手', '{name} has an AI assistant'],
  keptFrom: ['{name}的 {agent} 不会再找你，也看不到你写的。', "{name}'s {agent} will not contact you again, and does not get what you write."], cannotReach: ['{agent} 找不了{name}', "{agent} can't reach {name}"], replyTo: ['回{name}', 'Reply to {name}'], toYourAI: ['回你的 AI：{text}', 'To your AI: {text}'], tellThem: ['想跟{name}说什么？', 'What do you want to tell {name}?'],
  youAsked: ['你：{text}', 'You: {text}'], linesAfter: ['和后面 {count} 句', 'and the {count} lines after it'], lineAfter: ['和后面 1 句', 'and the line after it'], notSeen: ['{name}写的，{agent} 没看到', '{agent} has not seen what {name} wrote'], wroteUnseen: ['{name}写了“{text}', '{name} wrote “{text}'], showIt: ['给它看', 'Show it'], showThem: ['给它看', 'Show them'], keptAnswer: ['{name}回了，这句没给 {agent}', '{name} has answered. {agent} was not given this one'],
  leftOut: ['有 {count} 条没给它看', '{count} of them were not given to it'], readMyself: ['自己读一下', 'Read them yourself'], bothHave: ['{names}有自己的 AI 助手', '{names} have AI assistants'], twoOf: ['{one}和{two}', '{one} and {two}'], mayAnswer: ['我不在时，可以替我回', 'May answer while I am away'], wroteLately: ['它最近替我写的', 'What it wrote for me lately'], theirAI: ['{name}的 AI', "{name}'s AI"], myAI: ['你的 AI', 'Your AI'], iGaveIt: ['你交给它的', 'Given to it by you'],
  isIn: ['{agent} 接上了', '{agent} is connected'],
  helpReply: ['帮我想想怎么回', 'Help me reply'], keepIt: ['别说，接着约', "Don't say why, go on"], tellIt: ['告诉它', 'Tell it'],
  tonight: ['今晚 10 点', '10 tonight'], noon: ['明天中午', 'Tomorrow at noon'], noonToday: ['今天中午', 'Noon'], tomorrowNight: ['明晚 10 点', '10 tomorrow night'],
  // a message
  reply: ['回复', 'Reply'], forward: ['转发', 'Forward'], edit: ['编辑', 'Edit'], takeBack: ['撤回', 'Take back'], more: ['更多', 'More'], copy: ['复制', 'Copy'], edited: ['已编辑', 'edited'],
  open: ['打开', 'Open'], photo: ['图片', 'Photo'], photos: ['照片', 'Photos'], voice: ['语音消息', 'Voice message'], notHeard: ['没听过', 'not heard yet'], cannotPlay: ['这条语音在这里放不出来', 'This voice message cannot be played here'], chatInfo: ['聊天信息', 'Chat info'],
  // who has read it: the tick beside my message, and the sheet behind it
  sent: ['发出去了', 'Sent'], seenBy: ['看过', 'Read by'], nobodyRead: ['还没有人看', 'Nobody yet'], cannotSee: ['看不到', "You can't see whether"], receipts: ['已读回执', 'Read receipts'], privacy: ['隐私与账号', 'Privacy and account'],
  yesterday: ['昨天', 'Yesterday'],
  newOnes: ['以下是新消息', 'New messages from here'], catchUp: ['跟上 {count} 条新消息', 'Catch up on {count} new'], toLatest: ['跳到最新消息', 'Jump to latest message'], waitsForIt: ['等 dots 来看', 'Waiting for dots to look in'],
  findHere: ['查找聊天内容', 'Search this chat'], before: ['上一条结果', 'Previous match'], endSearch: ['关闭搜索', 'Close search'],
  // moving about
  back: ['返回聊天列表', 'Back to chats'], backOne: ['返回', 'Back'], close: ['关掉', 'Close'],
  // the card
  works: ['可以', 'Works for me'], another: ['换个时间', 'Another time'], when: ['换到什么时候？', 'When instead?'], withoutMe: ['这次我不参加', 'Leave me out this time'], change: ['改一下', 'Change it'], toAll: ['发给大家', 'Send to everyone'], toOne: ['发给{name}', 'Send to {name}'],
  agreed: ['说好了', 'Agreed'], myself: ['我自己来', "I'll do it myself"], stop: ['停下', 'Stop'], stopped: ['你停下了', 'You stopped it'],
  nobodyYet: ['到点了，还没人回', 'Time is up, and nobody has answered'], oneMissing: ['到点了，{name}还没回', 'Time is up, and {name}'], askAlone: ['单独问{name}', 'Ask {name} alone'], answeredAlone: ['{name}单独回你了', '{name} has answered you alone'],
  remindsCard: ['下午 6 点提醒一次', 'Reminds at 6 pm'], stillMissing: ['还差{name}', '{name} is missing'], whatTheySay: ['{name}怎么说？', 'What did {name} say?'],
  stillWaits: [/还在等你$/, /[Ss]till waiting for you$/], youSaidYes: ['你说：行呀', 'You said: Sure'],
  callOff: ['不约了', 'Call it off'], calledOff: ['{name}说不约了', '{name} called it off'], youCalledOff: ['你说不约了', 'You called it off'],
  heldNumber: ['这句话里有你的电话号码，还没发给大家', 'It has a phone number in it'], onlyTwo: ['上面这几个人看得到这张卡片', 'The people named above can see this card'], sendIt: ['发出去', 'Send it'], dontSend: ['不发', "Don't send"],
  letIt: ['让 {agent} 去商量', 'Let {agent} do it'], takeWishBack: ['不换了', 'Never mind'], stillOn: ['{text}，还要吗？', '{text}: still on?'], thisInstead: ['不要了，换成这个', 'No, this one instead'], keepBoth: ['两个都留着', 'Keep both'], wantsOther: ['{name}想换个时间', '{name} asks for another time'], wishWaits: ['你想换个时间，等 {agent} 来', 'You want another time, waiting for {agent}'], replaces: ['换掉：{text}', 'Replaces: {text}'], theySaid: ['它们说了什么', 'What they said'],
  notSent: ['未发送', 'Not sent'],
  // the door of a server that nobody is on yet, and the one a friend's link opens
  firstHere: ['这里还没有人，你是第一个', 'Nobody is here yet. You are the first'], myName: ['朋友怎么叫你', 'What do friends call you'], comeIn: ['进来', 'Come in'], join: ['加入群聊', 'Join the group'],
  newChat: ['发起聊天', 'Start a chat'], newGroup: ['发起群聊', 'New group'], groupName: ['群聊名称', 'Group name'], create: ['建群', 'Create group'], bringThem: ['叫朋友进来', 'Bring your friends in'], cameByLink: ['点开你的链接进来了', 'joined with your link'], invitedYou: ['{name}邀请你加入群聊', '{name} invited you to this group'],
  // a group
  info: ['聊天信息', 'Chat info'], takeOutOne: ['移出群成员', 'Take somebody out'], takeOutNow: ['移出', 'Take out'], outOfIt: ['你不在“{group}”群里了', 'You are no longer in "{group}"'], linkEnded: ['这个链接过期了', 'This link has ended'], save: ['保存', 'Save'], tookOut: ['你把{name}移出了群聊', 'You took {name} out of the group'], renamedIt: ['{name}把群名改成了“{group}”', '{name} renamed the group "{group}"'], deadLink: ['这个链接不能用了', 'This link no longer works'],
  // me on two devices
  otherDevice: ['在另一台手机或电脑上用', 'Use on another phone or computer'], copyLink: ['复制链接', 'Copy link'], signItOut: ['退出那台', 'Sign it out'], signedOutHere: ['这台已经退出了', 'You are signed out here'], iAm: ['我是{name}', 'Continue as {name}'], nameTaken: ['这里已经有个{name}了。是你，就在原来那台上点“{row}”', 'There is a {name} here already. If it is you, tap “{row}” where you were before'], pasteLink: ['粘贴链接', 'Paste the link'], forMyself: ['这个链接是{name}给自己用的', '{name} made this link for their own use'],
  // the sheet that connects my agent
  connectMine: ['接上我的 Agent', 'Connect my agent'], overThere: ['在 Claude 里点 Add，再点 Connect', 'In Claude tap Add, then Connect'], willSee: ['看得到：你交给它的，别人回它的', 'Sees: what you give it, what people answer it'],
  // my page
  profilePhoto: ['头像', 'Profile photo'], calledName: ['名字', 'Name'], languageAndLook: ['语言和外观', 'Language and look'], dark: ['深色', 'Dark'], signInFile: ['登录文件', 'Sign-in file'], chooseFile: ['选择登录文件', 'Choose sign-in file'], signOut: ['退出登录', 'Sign out'], noWayBack: ['没有登录文件', 'Without your sign-in file'],
  // the list of my chats
  pin: ['置顶聊天', 'Pin'], mute: ['消息免打扰', 'Mute'], hideChat: ['不显示该聊天', 'Hide this chat'], draft: ['草稿', 'Draft'], named: ['有人@我', 'You were mentioned'], unread: ['{count} 条未读', '{count} unread'],
  // calls
  voiceCall: ['语音通话', 'Voice call'], videoCall: ['视频通话', 'Video call'], pickUp: ['接受', 'Accept'], refuse: ['拒绝', 'Decline'], hangUp: ['挂断', 'End call'], micOff: ['麦克风静音', 'Mute microphone'], micOn: ['打开麦克风', 'Unmute microphone'], refused: ['对方已拒接', 'Call declined'], missedCall: ['未接语音通话', 'Missed voice call'], refusedVideo: ['已拒绝的视频通话', 'Declined video call'], inTheCall: ['通话中：', 'In the call:'], joinCall: ['加入', 'Join'],
  // a voice note
  record: ['录制语音消息', 'Record voice message'], sendVoice: ['发送语音', 'Send voice note'], cancel: ['取消', 'Cancel'],
  // photos and files
  file: ['文件', 'File'], tooBig: ['请选择小于 10 MB 的文件', 'Choose a file smaller than 10 MB'],
  // a plan that I put up by hand, and what I can say to one: another time, that I cannot come, that it is off
  you: ['你', 'you'], plan: ['约一下', 'Make a plan'], planWhen: ['什么时候？', 'When?'], waitsFor: ['等{name}点头', 'Waiting for {name}'], youSaid: ['你说可以了', 'You said yes'], wantOther: ['想换个时间', "I'd like another time"], cannotGo: ['我去不了了', "I can't make it"], cannotGoAsk: ['去不了了？', "Can't make it?"], thinkAgain: ['再想想', 'Keep it'], offForAll: ['都不约了', 'Call it off for everyone'], notThere: ['这次不参加：{names}', 'Not taking part: {names}'],
  // a list is taken back, for it is no time that one calls off
  takeListBack: ['收回', 'Take it back'], takeListBackAsks: ['收回？', 'Take it back?'], iTookListBack: ['你收回了', 'You took it back'], tookListBack: ['{name}收回了', '{name} took it back'],
  // what one may ask, under the empty box for my agent
  findTime: ['约大家', 'Find a time'], askIf: ['问问大家', 'Ask if…'], findTimeWith: ['约{name}', 'Find a time'], askThemIf: ['问问{name}', 'Ask if…'],
  // the page about my agent
  myAgents: ['我的 Agent', 'My agents'], maySay: ['关于我，它可以说什么', 'What it may say about me'], disconnect: ['断开', 'Disconnect'], andKeep: ['断开，写过的留着', 'Disconnect, keep what it wrote'], tookBackMine: ['你撤回了一条消息', 'You took back a message'],
  // the demo
  guide: ['演示指南', 'Demo guide'], contacts: ['通讯录', 'Contacts'], demo: ['演示', 'Demo'], switch: ['切换', 'Switch'], go: ['前往', 'Go'], ownWords: ['都回了', 'Everyone has replied'], changeLine: ['改我那句', 'Change my line'], offered: ['“{text}”，写进去吗？', '“{text}”: add it?'], addIt: ['写进去', 'Add it'], addYours: ['补一句', 'Add yours'], yourLine: ['等你说一句', 'Add yours'], onlyMissing: ['就差{name}还没说', 'Still missing: {name}'], notAsked: ['这句没问：', 'This was not asked:'],
  // who may read here
  askFriend: ['问{name}', 'Ask {name}'], letRead: ['让它看', 'Let it'], agentsHere: ['这里的 Agent', 'Agents here'],
  // a friend's agent that comes to me, and what I have chosen for that under Me
  aboutMe: ['我', 'Me'], chats: ['聊天', 'Chats'], comesToMe: ['别人的 Agent 找我时', 'When another agent comes to me'], tenMinutes: ['10 分钟没回，就让我的 Agent 去商量', 'My agent takes it up after 10 minutes'], atOnce: ['直接让我的 Agent 去商量', 'My agent takes it up at once'], ifNot: [/^你不回的话，\d{1,2}:\d{2} dots 去商量$/, /^If you don't answer, dots takes it up at \d{1,2}:\d{2}( [AP]M)?$/],
  notIn: ['不要', 'No'],
  keepAway: ['别让它找我', 'Keep it away from me'], keptAway: ['不会再找你', 'will not contact you again'], undo: ['恢复', 'Undo'],
  backOnline: ['又连上了', 'Connected again'], newFrom: ['{name}发来了消息', 'New message from {name}'], newIn: ['{group}有新消息', 'New messages in {group}'], namedIn: ['{group}里有人@你', 'You were mentioned in {group}'], offline: ['你已离线', 'You are offline'], unshown: ['这条显示不出来', 'This one cannot be shown'],
};
export const say = (lang, key, fill = {}) => {
  if (!WORDS[key]) throw new Error(`No word "${key}" in words.mjs`);
  return Object.entries(fill).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), WORDS[key][lang === 'zh' ? 0 : 1]);
};
