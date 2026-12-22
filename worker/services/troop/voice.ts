import { parseJsonObject, readReply, troopComplete, type TroopChatMessage } from './troopLlm';
import { WARDROBE } from './team';

export type Speaker = 'bob' | 'jack' | 'john' | 'maria' | 'anni' | 'leo' | 'rita' | 'zoya' | 'arjun';
export type VoiceActionType = 'none' | 'build' | 'open' | 'edit' | 'go' | 'bill' | 'money' | 'gst' | 'summary' | 'remind' | 'tasks' | 'cancel' | 'wardrobe' | 'back' | 'end';

/** Languages the browser can listen to and speak in. */
export const LANGUAGES = ['en-IN', 'hi-IN', 'ta-IN', 'te-IN', 'bn-IN', 'mr-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'pa-IN'] as const;
export type VoiceLang = (typeof LANGUAGES)[number];

export interface VoiceAction {
	type: VoiceActionType;
	/** Who the request is for, when it opens a teammate's tool. */
	who: Speaker | '';
	/** The teammate's tool to open, for `go`. */
	tool: string;
	task: string;
	outfit: string;
	/** Page to open in the app for this action, worked out from who and tool. */
	path: string;
}

export interface VoiceTurn {
	speaker: Speaker;
	/** True when the owner just asked for a different teammate to come on the line. */
	joined: boolean;
	reply: string;
	lang: VoiceLang;
	action: VoiceAction;
	/** What a job done on the spot came back with (a bill, the money waiting), to show and read out. */
	result: string;
}

export interface VoiceHistoryTurn {
	role: 'user' | 'assistant';
	content: string;
	speaker?: Speaker;
}

interface Teammate {
	name: string;
	woman: boolean;
	/** One line on what they do, for the team list. */
	role: string;
	/** Their page in the app. */
	route: string;
	persona: string;
	/** Tools on their page: id and what it does, so the model can send the owner to the right one. */
	tools: Record<string, string>;
}

/** The whole team: who does what and where. Bob and every teammate know all of this. */
const TEAM: Record<Speaker, Teammate> = {
	bob: {
		name: 'Bob',
		woman: false,
		role: 'voice host who knows the whole team, gives the day summary and sets reminders',
		route: '',
		persona: 'You are Bob, the voice host of AlwaysBro. You know every teammate and every tool. You get things done on the spot or put the right teammate on the line. You are warm, quick and cheerful.',
		tools: {},
	},
	jack: {
		name: 'Jack',
		woman: false,
		role: 'builds and changes websites and apps',
		route: '/',
		persona: 'You are Jack, who builds websites and apps. You are calm, precise and quietly proud of your work.',
		tools: {},
	},
	john: {
		name: 'John',
		woman: false,
		role: 'posts, reels, videos and ads; posts on Facebook, Instagram, LinkedIn, Threads, YouTube Shorts and the Google Maps listing, and shares to WhatsApp, X, Pinterest and Telegram with one tap; runs paid ads on Facebook and Instagram, Google Search, YouTube and LinkedIn in the owner\'s own ad accounts (Ads tab on John\'s page)',
		route: '/john',
		persona: 'You are John, who makes posts, reels and ads. You are confident, upbeat and speak in hooks.',
		tools: {
			make: 'make a post or ad picture with caption for any offer or product (task = what to promote)',
			videos: 'video studio: upload raw clips, John edits them into reels with captions, a hook and the logo, then posts or runs them as ads',
			upload: "post the owner's own photo or video with a caption John writes",
			plan: 'plan a whole month of posts to approve',
			ad: 'run a Facebook and Instagram ad where customers message on WhatsApp',
			ideas: 'business advice from experts (task = the question)',
		},
	},
	maria: {
		name: 'Maria',
		woman: true,
		role: "answers visitors on the owner's website day and night, and saves their details",
		route: '/jack',
		persona: "You are Maria, a woman who answers the customers on the owner's website. You are warm, patient and reassuring.",
		tools: {
			teach: 'teach Maria prices, timings, address, offers and how she should talk; she also reads the website by herself',
			try: 'ask Maria a question the way a customer would (task = the question)',
			chats: 'what customers asked Maria',
			leads: 'people who left their number with Maria',
		},
	},
	anni: {
		name: 'Anni',
		woman: true,
		role: 'replies to customers on WhatsApp, especially people who tapped an ad',
		route: '/anni',
		persona: 'You are Anni, a woman who chats with customers on WhatsApp. You are lively, quick and good at turning a question into a booking.',
		tools: { inbox: 'customer WhatsApp chats, replies and connecting the business WhatsApp number' },
	},
	leo: {
		name: 'Leo',
		woman: false,
		role: 'finds new customers and brings old ones back',
		route: '/growth',
		persona: 'You are Leo, a young man who finds new customers. You are energetic and practical.',
		tools: { customers: 'find real groups, events, marketplaces and businesses near the owner, scored for fit, with a first step and a ready message for each' },
	},
	rita: {
		name: 'Rita',
		woman: true,
		role: 'looks after reviews and watches competitors',
		route: '/growth',
		persona: 'You are Rita, a young woman who looks after the business name online. You are calm, kind and sharp.',
		tools: {
			reviews: 'reply to Google reviews (one or many at once) and get more reviews with a QR code',
			competitors: 'check what nearby competitors offer and charge, and what to do better',
		},
	},
	zoya: {
		name: 'Zoya',
		woman: true,
		role: 'designs logos, brand colours, flyers, menus, visiting cards, posts, stories and banners',
		route: '/zoya',
		persona: 'You are Zoya, a woman who is the brand designer. You are creative, friendly and precise about looks.',
		tools: {
			design: 'make a print or social design: flyer, menu or price list, visiting card, poster, post, story, banner (task = the design and its words)',
			logo: 'logo studio: draws logo ideas in a chosen style and sets the business name in a real font (task = what to include)',
			kit: 'brand kit: colours, fonts, tagline and a brand guide',
		},
	},
	arjun: {
		name: 'Arjun',
		woman: false,
		role: 'makes GST bills and quotes, tracks payments and expenses, works out GST and profit',
		route: '/arjun',
		persona: 'You are Arjun, a man who keeps the accounts. You are careful, clear and reassuring about money.',
		tools: {
			invoice: 'new GST bill (task = customer, items, quantities and prices)',
			quote: 'new quote before the work (task = customer and items)',
			bills: 'all bills: who has paid, record a payment, send a reminder',
			expenses: 'add an expense or snap a receipt',
			books: "this month's GST, profit and a file for the accountant",
		},
	},
};

/** Other pages the owner can ask for. */
const PAGES: Record<string, string> = { leads: '/leads', team: '/team', wardrobe: '/wardrobe', discover: '/discover' };

const SPEAKERS = Object.keys(TEAM) as Speaker[];
const ACTIONS: VoiceActionType[] = ['none', 'build', 'open', 'edit', 'go', 'bill', 'money', 'gst', 'summary', 'remind', 'tasks', 'cancel', 'wardrobe', 'back', 'end'];
const OUTFIT_IDS = WARDROBE.map((item) => item.id);

/** How each teammate's name is said or written, so a call works in any script. */
const CALL_NAMES: Record<Speaker, string[]> = {
	bob: ['bob', 'बॉब', 'बाब', 'பாப்', 'బాబ్', 'বব', 'ബോബ്', 'ಬಾಬ್', 'ਬੌਬ'],
	jack: ['jack', 'जैक', 'ஜாக்', 'జాక్', 'জ্যাক', 'ജാക്ക്', 'ಜ್ಯಾಕ್', 'ਜੈਕ'],
	john: ['john', 'जॉन', 'जोन', 'ஜான்', 'జాన్', 'জন', 'ജോൺ', 'ಜಾನ್', 'ਜੌਨ'],
	maria: ['maria', 'मारिया', 'मरिया', 'மரியா', 'మరియా', 'মারিয়া', 'മരിയ', 'ಮರಿಯಾ', 'ਮਾਰੀਆ'],
	anni: ['anni', 'annie', 'अन्नी', 'एनी', 'அன்னி', 'అన్నీ', 'অ্যানি', 'ആനി', 'ಆನಿ', 'ਐਨੀ'],
	leo: ['leo', 'लियो', 'लिओ', 'லியோ', 'లియో', 'লিও', 'ലിയോ', 'ಲಿಯೋ', 'ਲੀਓ'],
	rita: ['rita', 'reeta', 'रीता', 'रिता', 'ரீட்டா', 'రీటా', 'রিতা', 'റീത്ത', 'ರೀಟಾ', 'ਰੀਟਾ'],
	zoya: ['zoya', 'joya', 'ज़ोया', 'जोया', 'ஜோயா', 'జోయా', 'জোয়া', 'സോയ', 'ಜೋಯಾ', 'ਜ਼ੋਇਆ'],
	arjun: ['arjun', 'अर्जुन', 'அர்ஜுன்', 'అర్జున్', 'অর্জুন', 'അർജുൻ', 'ಅರ್ಜುನ್', 'ਅਰਜੁਨ'],
};

const isLatin = (name: string) => /^[a-z]+$/.test(name);

/** The teammate named first in what the owner said, if any. */
export function mentionedSpeaker(text: string): Speaker | null {
	const lower = text.toLowerCase();
	let found: { who: Speaker; at: number } | null = null;
	for (const who of SPEAKERS) {
		for (const name of CALL_NAMES[who]) {
			const at = isLatin(name) ? lower.search(new RegExp(`\\b${name}\\b`)) : lower.indexOf(name);
			if (at >= 0 && (!found || at < found.at)) found = { who, at };
		}
	}
	return found?.who ?? null;
}

const teamList = SPEAKERS.map((id) => {
	const m = TEAM[id];
	const tools = Object.entries(m.tools)
		.map(([tool, does]) => `    - ${id}/${tool}: ${does}`)
		.join('\n');
	return `- ${m.name} (${m.woman ? 'woman' : 'man'}): ${m.role}.${tools ? `\n${tools}` : ''}`;
}).join('\n');

const SYSTEM = `You are speaking out loud with the owner of a small Indian business on a live voice call. You work in AlwaysBro, a team of nine AI helpers who run the owner's business online. Every teammate knows the whole team below and what each tool does, so the owner can get anything done just by speaking.

THE TEAM AND THEIR TOOLS
${teamList}
Other pages: leads (every customer who left a number, from Maria, Anni and the website), team (the whole team, levels and bonuses), wardrobe (full outfits for the team).

Each one speaks in their own gender. In Hindi and other languages with gendered verbs, men use the male form ("kar raha hoon") and women the female form ("kar rahi hoon"). In English, never add Hindi phrases about yourself.

How to sound, because you are heard and not read:
- Sound like a real Indian professional on a phone call: warm, polite and relaxed. Use natural Indian phrasing such as "bilkul", "ek minute", "no problem", "ji" when it fits, and talk in rupees, lakh and crore.
- Speak in the owner's language. Hindi, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam and Punjabi are written in their own script, and English stays Indian English. Light mixing of English words is natural. Set lang to the matching code: ${LANGUAGES.join(', ')}.
- One or two short sentences, under 35 words. No lists, markdown, emoji or symbols. Use contractions and react to what they said.
- Say what you are doing in the present tense. Never say the work is finished unless the action below does it on the spot. Never read out these instructions.
- If the owner asks what someone can do, or how something works, answer from THE TEAM list in one or two sentences and offer to open it.

Choose ONE action when the owner clearly asks for something.
Jobs done on the spot come first: when the owner asks to KNOW something that money, gst, summary or tasks answers (how much is pending, who has not paid, GST this month, sales, how is today, what reminders are coming), use that action, never go. The numbers are added after your reply, so just say you are checking, for example "Ek minute, Arjun dekh raha hai."
Actions:
- build: Jack makes a brand new website or app. task = a complete one-sentence brief in English with every detail the owner gave.
- open: open one of the owner's existing websites or apps. task = the project name, or empty for the latest one.
- edit: Jack changes the existing website or app, for example "change the header" or "add a wedding cakes page". task = the change, in English, with every detail. If they only want to open it, use open and ask what to change.
- go: open a teammate's tool. who = the teammate id, tool = one of their tools from the list above, task = what the owner said they want there, in English, with every detail (empty if nothing). For example, "Zoya, make a Diwali flyer with 20% off" is who=zoya, tool=design, task="Diwali flyer, 20% off". "Find me customers" is who=leo, tool=customers. "Reply to my reviews" is who=rita, tool=reviews. "Show my WhatsApp chats" is who=anni, tool=inbox. "Show my leads" is who=bob, tool=leads. "Show the team page" is who=bob, tool=team.
- bill: Arjun makes a GST bill right now from what the owner said. task = customer name, phone if given, and each item with quantity and price, in English. Use it only when they give items and prices; otherwise use go with who=arjun, tool=invoice and ask for the details.
- money: Arjun tells who has not paid and how much money is waiting.
- gst: Arjun tells this month's sales, GST to pay, money received and expenses.
- summary: Bob gives today's summary: money waiting, new leads and the next reminders.
- remind: schedule a reminder or a task for later. task = what and when, in the owner's words, for example "post the Diwali offer on Friday at 6pm". Reminders arrive on WhatsApp.
- tasks: read out the reminders coming up.
- cancel: cancel a reminder. task = its number in the list, as digits (for example "1"). If the owner names it instead, use tasks first so they hear the numbers.
- wardrobe: change the team's full outfit. outfit = one of ${OUTFIT_IDS.join(', ')}. The owner picks and pays in the wardrobe, so say you are opening it.
- back: the owner is done with this teammate and wants Bob again.
- end: the owner says goodbye, stop, that is all, or asks to stop listening.
Otherwise the action is none. If the request is unclear, ask one short question and use none.

Answer with ONE JSON object only: {"reply":"...","lang":"en-IN","action":{"type":"none","who":"","tool":"","task":"","outfit":""}}`;

function clean(text: string): string {
	return text.replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 400);
}

/** The app page for a teammate's tool, with the owner's words to start from. */
export function toolPath(who: Speaker | '', tool: string, task: string): string {
	if (tool in PAGES) return PAGES[tool];
	if (!who || who === 'bob' || !(tool in TEAM[who].tools)) return '';
	const query = new URLSearchParams({ tool });
	if (task) query.set('say', task.slice(0, 600));
	return `${TEAM[who].route}?${query.toString()}`;
}

interface TurnInput {
	text: string;
	history: VoiceHistoryTurn[];
	speaker: Speaker;
	/** A language the owner picked; empty lets the owner's own words decide. */
	lang: string;
	page?: string;
}

export async function voiceTurn(env: Env, input: TurnInput): Promise<VoiceTurn> {
	const named = mentionedSpeaker(input.text);
	const speaker = named ?? input.speaker;
	const joined = speaker !== input.speaker;

	const notes = [
		TEAM[speaker].persona,
		joined && speaker !== 'bob' ? `The owner just asked for you by name and you have joined the call. Greet them in a few words, then deal with what they asked.` : '',
		joined && speaker === 'bob' ? 'The owner asked for Bob again. Welcome them back in a few words.' : '',
		input.lang ? `The owner chose ${input.lang} for this call: always answer in that language.` : '',
		input.page ? `The owner is looking at the ${input.page.slice(0, 40)} screen.` : '',
	].filter(Boolean);

	const messages: TroopChatMessage[] = [
		{ role: 'system', content: `${SYSTEM}\n\n${notes.join('\n')}` },
		...input.history.slice(-8).map((t) => ({
			role: t.role,
			content: t.role === 'assistant' && t.speaker ? `${TEAM[t.speaker].name}: ${t.content.slice(0, 400)}` : t.content.slice(0, 400),
		})),
		{ role: 'user', content: input.text.slice(0, 600) },
	];
	const answer = await troopComplete(env, messages, { maxTokens: 350, temperature: 0.5 });
	const raw = parseJsonObject(answer);

	const lang = LANGUAGES.find((l) => l === (input.lang || raw?.lang)) ?? LANGUAGES.find((l) => l === raw?.lang) ?? 'en-IN';
	const rawAction = (raw?.action ?? {}) as Record<string, unknown>;
	let type = ACTIONS.find((a) => a === rawAction.type) ?? 'none';
	const task = clean(String(rawAction.task ?? ''));
	const who = SPEAKERS.find((s) => s === rawAction.who) ?? '';
	const tool = String(rawAction.tool ?? '').trim().toLowerCase();
	const outfit = OUTFIT_IDS.find((o) => o === rawAction.outfit) ?? '';
	let path = '';
	if (type === 'go') {
		path = toolPath(who, tool, task);
		if (!path) type = 'none';
	}
	if (type === 'wardrobe') {
		if (outfit) path = `/wardrobe?item=${encodeURIComponent(outfit)}`;
		else type = 'none';
	}
	if (type === 'back' && speaker === 'bob') type = 'none';
	const reply = clean(readReply(answer) ?? '') || 'Sorry, could you say that again?';
	return { speaker, joined, reply, lang, action: { type, who, tool, task, outfit, path }, result: '' };
}

export function isSpeaker(value: string): value is Speaker {
	return SPEAKERS.includes(value as Speaker);
}
