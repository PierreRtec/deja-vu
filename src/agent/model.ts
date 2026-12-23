// Accès au modèle : API Anthropic d'abord, OpenRouter en secours quand elle
// refuse (plafond de dépense atteint, surcharge). OpenRouter parle le format
// Anthropic, d'où le même fournisseur avec une autre adresse.
import { anthropic, createAnthropic } from '@ai-sdk/anthropic';
import { APICallError, RetryError, type LanguageModel } from 'ai';

/** `claude-sonnet-5-5` devient `anthropic/claude-sonnet-5.5`. */
export function openRouterId(modelId: string): string {
  return `anthropic/${modelId.replace(/-(\d+)-(\d+)$/, '-$1.$2')}`;
}

export async function withFallback<T>(
  modelId: string,
  run: (model: LanguageModel) => Promise<T>,
): Promise<T> {
  try {
    return await run(anthropic(modelId));
  } catch (e) {
    const key = process.env.OPENROUTER_API_KEY;
    if (!key || !(APICallError.isInstance(e) || RetryError.isInstance(e))) throw e;
    console.warn('API Anthropic refusée, bascule sur OpenRouter');
    const openRouter = createAnthropic({ baseURL: 'https://openrouter.ai/api/v1', authToken: key });
    return run(openRouter(openRouterId(modelId)));
  }
}
