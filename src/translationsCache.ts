import { ProjectAPI } from './api';
import { getProjectApiKey, onContentChanged, onProjectChanged } from './extension';

export interface KeyTranslation {
	language: string;
	text: string;
}

const cache = new Map<string, KeyTranslation[]>();
const pending = new Map<string, Promise<KeyTranslation[]>>();

const cacheKey = (key: string, namespace: string): string => `${namespace}::${key}`;

export const getCachedTranslations = (key: string, namespace: string): KeyTranslation[] | undefined => {
	return cache.get(cacheKey(key, namespace));
};

export const fetchTranslations = async (key: string, namespace: string): Promise<KeyTranslation[]> => {
	const cached = cache.get(cacheKey(key, namespace));
	if (cached) {
		return cached;
	}

	const inFlight = pending.get(cacheKey(key, namespace));
	if (inFlight) {
		return inFlight;
	}

	const apiKey = getProjectApiKey();
	if (!apiKey) {
		return [];
	}

	const request = (async () => {
		const projectApi = new ProjectAPI(apiKey);
		const translations = await projectApi.getTranslationsForKey(key, namespace);
		const result: KeyTranslation[] = translations
			.filter((entry: { text?: string }) => !!entry.text)
			.map((entry: { language: string; text: string }) => ({ language: entry.language, text: entry.text }));
		cache.set(cacheKey(key, namespace), result);
		pending.delete(cacheKey(key, namespace));
		return result;
	})();

	pending.set(cacheKey(key, namespace), request);
	return request;
};

const clear = (): void => {
	cache.clear();
	pending.clear();
};

onContentChanged.event(clear);
onProjectChanged.event(clear);
