import { billFromText, cancelTask, listTasks, moneyText, scheduleTask, todaySummary } from './bobDesk';
import type { VoiceAction } from './voice';

/** Jobs Bob and the team do on the spot during a call, before anything opens. */
export const DONE_NOW = new Set(['bill', 'money', 'gst', 'summary', 'remind', 'tasks', 'cancel']);

/**
 * Carries out a spoken job that needs no screen and returns what came of it, with links.
 * `number` is the owner's linked WhatsApp number, where reminders arrive; empty when none is linked.
 */
export async function doNow(env: Env, userId: string, action: VoiceAction, number = ''): Promise<string> {
	switch (action.type) {
		case 'bill':
			return billFromText(env, userId, action.task);
		case 'money':
			return moneyText(env, userId, 'due');
		case 'gst':
			return moneyText(env, userId, 'gst');
		case 'summary':
			return todaySummary(env, userId);
		case 'tasks':
			return listTasks(env, userId);
		case 'cancel': {
			const position = Number.parseInt(action.task.replace(/\D/g, ''), 10);
			return Number.isFinite(position) && position > 0 ? cancelTask(env, userId, position) : listTasks(env, userId);
		}
		case 'remind': {
			if (!number) return 'Reminders come to your WhatsApp. Link your number once in Settings, then ask me again.';
			return (await scheduleTask(env, userId, number, action.task)).text;
		}
		default:
			return '';
	}
}
