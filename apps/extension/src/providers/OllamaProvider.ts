import { LLMProvider, Message } from './LLMProvider';
import { SYSTEM_PROMPT } from '../prompts/systemPrompt';

export class OllamaProvider implements LLMProvider {
  name = 'Ollama';
  private baseUrl = 'http://127.0.0.1:11434/api';
  private model: string;

  constructor(model: string = 'qwen3:8b') {
    this.model = model;
  }

  async sendMessage(messages: Message[]): Promise<string> {
    const allMessages = [{ role: 'system', content: SYSTEM_PROMPT }, ...messages];
    const response = await fetch(`${this.baseUrl}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.model, messages: allMessages, stream: false }),
    });

    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.statusText}`);
    }

    const data = await response.json() as { message: { content: string } };
    return data.message.content;
  }

  async streamMessage(
    messages: Message[],
    onToken: (token: string) => void,
    signal?: AbortSignal
  ): Promise<void> {
    const allMessages = [{ role: 'system', content: SYSTEM_PROMPT }, ...messages];

    const response = await fetch(`${this.baseUrl}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.model, messages: allMessages, stream: true }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`Ollama connection failed. Is Ollama running? (${response.status})`);
    }

    if (!response.body) {
      throw new Error('No response body from Ollama');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(line => line.trim() !== '');

        for (const line of lines) {
          try {
            const data = JSON.parse(line);
            if (data.message?.content) {
              onToken(data.message.content);
            }
          } catch {
            // Ignore malformed JSON lines
          }
        }
      }
    } catch (err) {
      // If aborted, swallow the AbortError gracefully
      if ((err as Error).name !== 'AbortError') {
        throw err;
      }
    } finally {
      reader.releaseLock();
    }
  }
}
