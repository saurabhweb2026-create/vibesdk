import { Link, useLocation } from 'react-router';

interface Section {
	heading: string;
	body: string[];
}

interface Doc {
	title: string;
	updated: string;
	sections: Section[];
}

const UPDATED = '30 November 2026';

const DOCS: Record<string, Doc> = {
	'/privacy': {
		title: 'Privacy Policy',
		updated: UPDATED,
		sections: [
			{ heading: 'Who we are', body: ['AlwaysBro (alwaysbro.com) gives small businesses an AI team: Jack builds websites, John runs ads and social posts, Maria answers visitors on the website and Anni answers customers on WhatsApp.'] },
			{
				heading: 'What we collect',
				body: [
					'Your account details (name and email) and the websites you build with us.',
					'When you connect Facebook, Instagram or WhatsApp: the name and ID of your Page, Instagram account, ad account and WhatsApp Business number, and the access token Meta gives us. Tokens are stored encrypted.',
					'The messages your customers send to your connected WhatsApp number or website chat, so the AI team can reply, and the posts, photos and videos you ask us to publish.',
				],
			},
			{
				heading: 'How we use it',
				body: [
					'Only to do what you ask: publish your posts, run your ads, reply to your customers and show you the results. We do not sell your data and we do not use Meta data for advertising of our own.',
					'Text you send to our AI team is processed by AI providers acting for us so that it can write replies and captions.',
				],
			},
			{ heading: 'Sharing', body: ['We share data only with the services needed to run the product (such as Meta, our hosting provider and AI providers) and when the law requires it.'] },
			{ heading: 'Your choices', body: ['You can disconnect Meta or WhatsApp at any time from John or Anni. That deletes the stored access token and connection details straight away. See the Data Deletion page for how to erase everything.'] },
			{ heading: 'Contact', body: ['Questions about your data: info@alwaysbro.com.'] },
			{ heading: 'Children', body: ['AlwaysBro is for businesses and is not meant for anyone under 18.'] },
		],
	},
	'/terms': {
		title: 'Terms of Service',
		updated: UPDATED,
		sections: [
			{ heading: 'Using AlwaysBro', body: ['You may use AlwaysBro for your own lawful business. You are responsible for what you publish and for the messages sent from your connected accounts.'] },
			{ heading: 'Connected accounts', body: ['When you connect Facebook, Instagram or WhatsApp, you confirm that you are allowed to manage them. You must follow the rules of those platforms. You can disconnect at any time.'] },
			{ heading: 'AI output', body: ['Our AI team writes captions, ads, replies and designs for you. Please review them. We do not promise results such as sales or followers.'] },
			{ heading: 'Plans and trials', body: ['Some teammates are free for a limited trial and others need a plan. Trial and plan details are shown in the product before you commit.'] },
			{ heading: 'Contact', body: ['Questions about these terms: info@alwaysbro.com.'] },
			{ heading: 'Stopping', body: ['You can stop using AlwaysBro at any time. We may suspend accounts that break these terms or the rules of the platforms we connect to.'] },
		],
	},
	'/data-deletion': {
		title: 'Data Deletion',
		updated: UPDATED,
		sections: [
			{
				heading: 'Remove your Meta connection',
				body: ['Sign in to AlwaysBro, open John (or Anni for WhatsApp) and press Disconnect. We delete your stored Page, Instagram, ad account and WhatsApp connection details and the access token immediately.'],
			},
			{
				heading: 'Remove the app from Facebook',
				body: ['In Facebook, open Settings, then Business Integrations (or Apps and Websites), choose AlwaysBro and press Remove. This also withdraws our access on Meta\'s side.'],
			},
			{
				heading: 'Delete everything',
				body: ['To erase your whole account, your websites, scheduled posts and chat history, ask us from inside AlwaysBro or email info@alwaysbro.com and we will delete it. When it is done you will receive confirmation.'],
			},
		],
	},
};

export default function Legal() {
	const { pathname } = useLocation();
	const doc = DOCS[pathname.replace(/\/$/, '')] ?? DOCS['/privacy'];
	return (
		<main className="mx-auto max-w-2xl px-5 py-12 text-text-secondary">
			<Link to="/" className="text-sm text-text-tertiary underline hover:text-text-primary">AlwaysBro</Link>
			<h1 className="mt-4 text-3xl font-semibold text-text-primary">{doc.title}</h1>
			<p className="mt-1 text-sm text-text-tertiary">Last updated {doc.updated}</p>
			{doc.sections.map((s) => (
				<section key={s.heading} className="mt-8">
					<h2 className="text-lg font-medium text-text-primary">{s.heading}</h2>
					{s.body.map((p) => (
						<p key={p} className="mt-2 text-sm leading-relaxed">{p}</p>
					))}
				</section>
			))}
			<nav className="mt-12 flex gap-4 text-sm text-text-tertiary">
				<Link to="/privacy" className="underline hover:text-text-primary">Privacy</Link>
				<Link to="/terms" className="underline hover:text-text-primary">Terms</Link>
				<Link to="/data-deletion" className="underline hover:text-text-primary">Data deletion</Link>
			</nav>
		</main>
	);
}
