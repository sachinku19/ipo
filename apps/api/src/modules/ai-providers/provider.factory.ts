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
  readonly modelName = env.AI_MODEL;
  isConfigured() {
    return Boolean(env.GEMINI_API_KEY);
  }
  async generate(req: AiGenerationRequest): Promise<AiGenerationResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? env.AI_TIMEOUT_MS);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        this.modelName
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
            ...(this.modelName.includes('2.5') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
          },
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`AI provider returned HTTP ${res.status}`);
      const json = (await res.json()) as any;
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      if (!text) throw new Error('Empty response from AI provider.');
      return {
        text,
        provider: this.providerName,
        model: this.modelName,
        usageTokens: json?.usageMetadata?.totalTokenCount ?? null,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

class OpenAiProvider implements AiProviderAdapter {
  readonly providerName = 'openai';
  readonly modelName = env.AI_MODEL || 'gpt-4o-mini';
  isConfigured() {
    return Boolean(env.OPENAI_API_KEY);
  }
  async generate(req: AiGenerationRequest): Promise<AiGenerationResponse> {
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
      if (!res.ok) throw new Error(`AI provider returned HTTP ${res.status}`);
      const json = (await res.json()) as any;
      const text = json?.choices?.[0]?.message?.content ?? '';
      if (!text) throw new Error('Empty response from AI provider.');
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
}

export function getAiProvider(): AiProviderAdapter {
  if (env.AI_PROVIDER === 'gemini' && env.GEMINI_API_KEY) return new GeminiProvider();
  if (env.AI_PROVIDER === 'openai' && env.OPENAI_API_KEY) return new OpenAiProvider();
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
