import type { AiProviderStatus } from '@ipovista/shared-types';
import { env } from '../../config/env.js';

export interface AiGenerationRequest {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  timeoutMs?: number;
  jsonMode?: boolean;
}

export interface AiGenerationResponse {
  text: string;
  provider: string;
  model: string;
  usageTokens: number | null;
}

export interface AiProviderAdapter {
  readonly providerName: string;
  readonly modelName: string | null;
  isConfigured(): boolean;
  generate(req: AiGenerationRequest): Promise<AiGenerationResponse>;
}

class DisabledProvider implements AiProviderAdapter {
  readonly providerName = 'none';
  readonly modelName = null;
  isConfigured() {
    return false;
  }
  async generate(): Promise<AiGenerationResponse> {
    throw new Error('No AI provider configured on the server.');
  }
}

class GeminiProvider implements AiProviderAdapter {
  readonly providerName = 'gemini';
  readonly modelName = env.AI_MODEL || 'gemini-2.5-flash';
  isConfigured() {
    return Boolean(env.GEMINI_API_KEY);
  }
  private getModelChain(): string[] {
    const primary = this.modelName.includes('gemini') ? this.modelName : 'gemini-2.5-flash';
    const fallbacks = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
    return Array.from(new Set([primary, ...fallbacks]));
  }
  async generate(req: AiGenerationRequest): Promise<AiGenerationResponse> {
    const models = this.getModelChain();
    let lastError = 'AI provider (gemini) request failed.';

    for (const model of models) {
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? env.AI_TIMEOUT_MS);
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            model
          )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: req.systemPrompt }] },
              contents: [{ role: 'user', parts: [{ text: req.userPrompt }] }],
              generationConfig: {
                maxOutputTokens: req.maxTokens ?? 1024,
                temperature: 0.2,
                ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
                ...(model === 'gemini-2.5-flash' ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
              },
            }),
            signal: controller.signal,
          });
          if (!res.ok) {
            lastError = `AI provider (gemini:${model}) returned HTTP ${res.status}`;
            if (res.status === 503 || res.status === 429 || res.status === 500) {
              if (attempt < 2) {
                await new Promise((r) => setTimeout(r, res.status === 429 ? 2000 : 1200));
                continue;
              }
              console.warn(`[ai] ${lastError}, trying next Gemini fallback model.`);
              break;
            }
            if (res.status === 404) {
              // Model unavailable for this API key — try next fallback model immediately
              break;
            }
            throw new Error(lastError);
          }
          const json = (await res.json()) as any;
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
          if (!text) {
            lastError = `Empty response from AI provider (gemini:${model}).`;
            break;
          }
          return {
            text,
            provider: this.providerName,
            model,
            usageTokens: json?.usageMetadata?.totalTokenCount ?? null,
          };
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            lastError = `AI provider (gemini:${model}) timed out.`;
            break;
          }
          throw err;
        } finally {
          clearTimeout(timer);
        }
      }
    }
    throw new Error(lastError);
  }
}

class OpenAiProvider implements AiProviderAdapter {
  readonly providerName = 'openai';
  readonly modelName = env.AI_MODEL.includes('gpt') ? env.AI_MODEL : 'gpt-4o-mini';
  isConfigured() {
    return Boolean(env.OPENAI_API_KEY);
  }
  async generate(req: AiGenerationRequest): Promise<AiGenerationResponse> {
    let lastStatus = 0;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? env.AI_TIMEOUT_MS);
      try {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.OPENAI_API_KEY}`,
          },
          body: JSON.stringify({
            model: this.modelName,
            messages: [
              { role: 'system', content: req.systemPrompt },
              { role: 'user', content: req.userPrompt },
            ],
            temperature: 0.2,
            max_tokens: req.maxTokens ?? 700,
            ...(req.jsonMode ? { response_format: { type: 'json_object' } } : {}),
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          lastStatus = res.status;
          if ((res.status === 503 || res.status === 429 || res.status === 500) && attempt < 2) {
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          throw new Error(`AI provider (openai) returned HTTP ${res.status}`);
        }
        const json = (await res.json()) as any;
        const text = json?.choices?.[0]?.message?.content ?? '';
        if (!text) throw new Error('Empty response from AI provider (openai).');
        return {
          text,
          provider: this.providerName,
          model: this.modelName,
          usageTokens: json?.usage?.total_tokens ?? null,
        };
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error(`AI provider (openai) returned HTTP ${lastStatus}`);
  }
}

class FailoverAiProvider implements AiProviderAdapter {
  readonly providerName: string;
  readonly modelName: string | null;

  constructor(
    private readonly primary: AiProviderAdapter,
    private readonly fallback: AiProviderAdapter
  ) {
    this.providerName = primary.providerName;
    this.modelName = primary.modelName;
  }

  isConfigured() {
    return this.primary.isConfigured() || this.fallback.isConfigured();
  }

  async generate(req: AiGenerationRequest): Promise<AiGenerationResponse> {
    try {
      return await this.primary.generate(req);
    } catch (primaryErr) {
      console.warn(
        `[ai] Primary provider (${this.primary.providerName}) failed, failing over to ${this.fallback.providerName}:`,
        primaryErr instanceof Error ? primaryErr.message : 'error'
      );
      return await this.fallback.generate(req);
    }
  }
}

export function getAiProvider(): AiProviderAdapter {
  const hasGemini = Boolean(env.GEMINI_API_KEY);
  const hasOpenAi = Boolean(env.OPENAI_API_KEY);
  if (env.AI_PROVIDER === 'gemini' && hasGemini) {
    return hasOpenAi ? new FailoverAiProvider(new GeminiProvider(), new OpenAiProvider()) : new GeminiProvider();
  }
  if (env.AI_PROVIDER === 'openai' && hasOpenAi) {
    return hasGemini ? new FailoverAiProvider(new OpenAiProvider(), new GeminiProvider()) : new OpenAiProvider();
  }
  return new DisabledProvider();
}

export function getAiProviderStatus(): AiProviderStatus {
  const provider = getAiProvider();
  const configured = provider.isConfigured();
  return {
    configured,
    provider: provider.providerName,
    model: provider.modelName,
    mode: configured ? 'LLM_ENABLED' : 'EVIDENCE_RETRIEVAL_ONLY',
    notice: configured
      ? `Connected to ${provider.providerName} (${provider.modelName}). Responses remain grounded strictly in verified data and cited chunks.`
      : 'No external LLM API key configured (AI_PROVIDER=none). IPOVISTA runs deterministic document retrieval, exact citation matching, and structured evidence briefs — never fabricating LLM answers.',
  };
}
