/**
 * How each teammate introduces themself on the landing page, in the Hindi-English mix owners speak.
 * `text` is shown on screen in Roman letters; `speech` is the same line with Hindi words in Devanagari,
 * so the voice pronounces them like a native speaker.
 */
export type IntroSpeaker = 'jack' | 'john' | 'maria' | 'anni' | 'leo' | 'rita' | 'zoya' | 'arjun' | 'bob';

export interface TeamIntro {
	id: IntroSpeaker;
	gender: 'm' | 'f';
	text: string;
	speech: string;
}

export const TEAM_INTROS: Record<IntroSpeaker, TeamIntro> = {
	jack: {
		id: 'jack',
		gender: 'm',
		text: 'Hi, main Jack hoon! Bas ek line mein apne business ke baare mein batao, aur main kuch hi minutes mein aapki website bana dunga. Menu, prices, photos, order button, sab kuch. Baad mein change chahiye? Bas bol dena.',
		speech: 'Hi, मैं Jack हूँ! बस एक line में अपने business के बारे में बताओ, और मैं कुछ ही minutes में आपकी website बना दूँगा। Menu, prices, photos, order button, सब कुछ। बाद में change चाहिए? बस बोल देना।',
	},
	john: {
		id: 'john',
		gender: 'm',
		text: 'Hey, main John! Aapke liye photos, reels aur videos banata hoon, Instagram, Facebook, LinkedIn aur YouTube pe post karta hoon, aur ads bhi chalata hoon. Aapke OK ke bina kuch bhi post nahi hoga.',
		speech: 'Hey, मैं John! आपके लिए photos, reels और videos बनाता हूँ, Instagram, Facebook, LinkedIn और YouTube पे post करता हूँ, और ads भी चलाता हूँ। आपके OK के बिना कुछ भी post नहीं होगा।',
	},
	maria: {
		id: 'maria',
		gender: 'f',
		text: 'Namaste, main Maria hoon. Aapki website pe din raat visitors ke sawaalon ka jawab deti hoon. Prices aur timings mujhe pata hain, booking leti hoon aur UPI link bhejti hoon, taaki payment seedha aapko mile.',
		speech: 'नमस्ते, मैं Maria हूँ। आपकी website पे दिन रात visitors के सवालों का जवाब देती हूँ। Prices और timings मुझे पता हैं, booking लेती हूँ और UPI link भेजती हूँ, ताकि payment सीधा आपको मिले।',
	},
	anni: {
		id: 'anni',
		gender: 'f',
		text: 'Hi, main Anni! WhatsApp pe aapke customers ko reply karti hoon, menu share karti hoon aur orders confirm karti hoon. Follow up bhi karti hoon, taaki koi customer chhoot na jaaye.',
		speech: 'Hi, मैं Anni! WhatsApp पे आपके customers को reply करती हूँ, menu share करती हूँ और orders confirm करती हूँ। Follow up भी करती हूँ, ताकि कोई customer छूट ना जाए।',
	},
	leo: {
		id: 'leo',
		gender: 'm',
		text: 'Main Leo hoon. Aapke aas paas woh log aur jagah dhoondhta hoon jinhe aapki zaroorat hai. Har hafte aapko plan milega ki kisse baat karni hai, aur pehla message bhi likha hua.',
		speech: 'मैं Leo हूँ। आपके आस पास वो लोग और जगह ढूँढता हूँ जिन्हें आपकी ज़रूरत है। हर हफ़्ते आपको plan मिलेगा कि किससे बात करनी है, और पहला message भी लिखा हुआ।',
	},
	rita: {
		id: 'rita',
		gender: 'f',
		text: 'Hi, main Rita hoon. Aapke Google reviews ka pyaara sa reply likhti hoon, aas paas ke competitors kya offer kar rahe hain woh dekhti hoon, aur batati hoon ki kya improve karna hai.',
		speech: 'Hi, मैं Rita हूँ। आपके Google reviews का प्यारा सा reply लिखती हूँ, आस पास के competitors क्या offer कर रहे हैं वो देखती हूँ, और बताती हूँ कि क्या improve करना है।',
	},
	zoya: {
		id: 'zoya',
		gender: 'f',
		text: 'Hey, main Zoya! Aapka logo aur brand colours design karti hoon, phir flyers, menu aur visiting cards. Sab kuch print ya post karne ke liye ready.',
		speech: 'Hey, मैं Zoya! आपका logo और brand colours design करती हूँ, फिर flyers, menu और visiting cards। सब कुछ print या post करने के लिए ready।',
	},
	arjun: {
		id: 'arjun',
		gender: 'm',
		text: 'Namaste, main Arjun. Seconds mein GST bill banata hoon, dikhata hoon ki kisne abhi tak paise nahi diye, aur unhe politely reminder bhejta hoon.',
		speech: 'नमस्ते, मैं Arjun। Seconds में GST bill बनाता हूँ, दिखाता हूँ कि किसने अभी तक पैसे नहीं दिए, और उन्हें politely reminder भेजता हूँ।',
	},
	bob: {
		id: 'bob',
		gender: 'm',
		text: "Main Bob hoon. Type nahi karna? Bas mujhse baat karo. Bolo 'Suresh ke liye teen hazaar ka bill bana do', aur main sahi teammate se kaam karwa dunga.",
		speech: 'मैं Bob हूँ। Type नहीं करना? बस मुझसे बात करो। बोलो, Suresh के लिए तीन हज़ार का bill बना दो, और मैं सही teammate से काम करवा दूँगा।',
	},
};

export function isIntroSpeaker(id: string): id is IntroSpeaker {
	return Object.prototype.hasOwnProperty.call(TEAM_INTROS, id);
}

/** Bump when any intro line changes, so cached audio is made again. */
export const INTRO_VERSION = 1;
