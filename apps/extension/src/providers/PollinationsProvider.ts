import { LLMProvider, Message } from './LLMProvider';
import { SYSTEM_PROMPT } from '../prompts/systemPrompt';

export class PollinationsProvider implements LLMProvider {
  name = 'Pollinations';
  private model: string;

  constructor(model: string = 'openai') {
    this.model = model;
  }

  async sendMessage(messages: Message[]): Promise<string> {
    const allMessages = [{ role: 'system', content: SYSTEM_PROMPT }, ...messages];
    
    const response = await fetch('https://text.pollinations.ai/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        messages: allMessages,
        stream: false
      })
    });

    if (!response.ok) {
      const errorData = await response.text();
      throw new Error(`Cloud API error: ${response.status} - ${errorData}`);
    }

    const data = await response.json() as any;
    return data.choices[0].message.content;
  }

  async streamMessage(
    messages: Message[],
    onToken: (token: string) => void,
    signal?: AbortSignal
  ): Promise<void> {
    const allMessages = [{ role: 'system', content: SYSTEM_PROMPT }, ...messages];

    const response = await fetch('https://text.pollinations.ai/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        messages: allMessages,
        stream: true
      }),
      signal
    });

    if (!response.ok) {
      const errorData = await response.text();
      throw new Error(`Cloud error: ${response.status} - ${errorData}`);
    }

    if (!response.body) throw new Error('No response body from cloud');

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.trim() === '') continue;
          if (line.trim() === 'data: [DONE]') return;

          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.choices && data.choices[0]?.delta?.content) {
                onToken(data.choices[0].delta.content);
              }
            } catch {
              // Ignore malformed JSON chunks
            }
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') throw err;
    } finally {
      reader.releaseLock();
    }
  }
}
