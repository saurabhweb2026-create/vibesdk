import { useEffect, useMemo, useState } from 'react';
import { apiClient, type OwnerLead } from '@/lib/api-client';
import { BTN_GHOST, INPUT, PANEL } from './troop-shared';

const SOURCE: Record<OwnerLead['source'], string> = { chat: 'Maria, website chat', form: 'Website form', whatsapp: 'Anni, WhatsApp' };
const when = (ms: number) => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

function downloadCsv(leads: OwnerLead[]) {
	const rows = [['Date', 'Website', 'From', 'Contact', 'Note'], ...leads.map((l) => [new Date(l.createdAt).toISOString(), l.siteTitle, SOURCE[l.source], l.contact, l.note])];
	const blob = new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = `alwaysbro-leads-${new Date().toISOString().slice(0, 10)}.csv`;
	a.click();
	URL.revokeObjectURL(url);
}

/** Maria's customer dashboard: every lead from website chat, enquiry forms and WhatsApp in one list. */
export default function LeadsPage() {
	const [leads, setLeads] = useState<OwnerLead[] | null>(null);
	const [query, setQuery] = useState('');
	const [source, setSource] = useState<OwnerLead['source'] | ''>('');

	useEffect(() => {
		apiClient
			.getOwnerLeads()
			.then((res) => setLeads(res.data?.leads ?? []))
			.catch(() => setLeads([]));
	}, []);

	const shown = useMemo(() => {
		const q = query.trim().toLowerCase();
		return (leads ?? []).filter((l) => (!source || l.source === source) && (!q || `${l.contact} ${l.note} ${l.siteTitle}`.toLowerCase().includes(q)));
	}, [leads, query, source]);

	const thisWeek = (leads ?? []).filter((l) => l.createdAt > Date.now() - 7 * 86_400_000).length;

	return (
		<main data-mode="dark" className="mx-3 my-5 max-w-5xl rounded-[2rem] bg-[#0b0b0d] px-5 py-10 text-white sm:mx-auto sm:my-8 sm:px-10">
			<h1 className="text-3xl font-medium tracking-[-0.02em] text-white">Your leads</h1>
			<p className="mt-2 text-sm text-white/55">Everyone who left their details with Maria, on a website form or with Anni on WhatsApp. {leads ? `${leads.length} in total, ${thisWeek} this week.` : ''}</p>

			<div className={`${PANEL} mt-6`}>
				<div className="flex flex-col gap-2 sm:flex-row">
					<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, phone, note" className={INPUT} />
					<select value={source} onChange={(e) => setSource(e.target.value as OwnerLead['source'] | '')} className={`${INPUT} sm:max-w-[220px]`}>
						<option value="" className="bg-neutral-900">Everywhere</option>
						{(Object.keys(SOURCE) as Array<OwnerLead['source']>).map((s) => (
							<option key={s} value={s} className="bg-neutral-900">
								{SOURCE[s]}
							</option>
						))}
					</select>
					<button type="button" disabled={shown.length === 0} onClick={() => downloadCsv(shown)} className={BTN_GHOST}>
						Download CSV
					</button>
				</div>

				{leads === null && <p className="mt-6 text-sm text-white/50">Loading…</p>}
				{leads && shown.length === 0 && <p className="mt-6 text-sm text-white/50">{leads.length === 0 ? 'No leads yet. Switch on Maria for your website, or connect Anni to WhatsApp.' : 'Nothing matches that search.'}</p>}

				{shown.length > 0 && (
					<div className="mt-5 overflow-x-auto">
						<table className="w-full text-left text-sm">
							<thead className="text-[12px] text-white/45">
								<tr>
									<th className="py-2 pr-4 font-normal">When</th>
									<th className="py-2 pr-4 font-normal">Contact</th>
									<th className="py-2 pr-4 font-normal">Note</th>
									<th className="py-2 pr-4 font-normal">From</th>
									<th className="py-2 font-normal">Website</th>
								</tr>
							</thead>
							<tbody>
								{shown.map((l) => (
									<tr key={`${l.siteId}-${l.createdAt}-${l.contact}`} className="border-t border-white/10 align-top text-white/85">
										<td className="whitespace-nowrap py-2 pr-4 text-white/55">{when(l.createdAt)}</td>
										<td className="py-2 pr-4">{l.contact}</td>
										<td className="py-2 pr-4 text-white/70">{l.note}</td>
										<td className="whitespace-nowrap py-2 pr-4 text-white/55">{SOURCE[l.source]}</td>
										<td className="py-2 text-white/55">{l.siteTitle}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</div>
		</main>
	);
}
