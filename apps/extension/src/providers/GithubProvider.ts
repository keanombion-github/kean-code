import { LLMProvider, Message } from './LLMProvider';
import { SYSTEM_PROMPT } from '../prompts/systemPrompt';


export class GithubProvider implements LLMProvider {
  name = 'GitHub Models';
  private apiKey: string;
  private model: string;

  constructor(apiKey: string, model: string = 'gpt-4o') {
    this.apiKey = apiKey;
    this.model = model;
  }

  async sendMessage(messages: Message[]): Promise<string> {
    const allMessages = [{ role: 'system', content: SYSTEM_PROMPT }, ...messages];
    
    const response = await fetch('https://models.inference.ai.azure.com/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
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
      throw new Error(`GitHub API error: ${response.status} - ${errorData}`);
    }

    const data = await response.json() as any;
    return data.choices[0].message.content;
  }

  async streamMessage(
    messages: Message[],
    onToken: (token: string) => void,
    signal?: AbortSignal
  ): Promise<void> {
    // Temporarily bypass streaming to ensure the response is captured perfectly.
    // Some endpoints change their SSE chunk format which breaks the parser.
    const fullResponse = await this.sendMessage(messages);
    if (signal?.aborted) return;
    
    // Simulate a quick stream so the UI still feels responsive
    const chunkSize = 10;
    for (let i = 0; i < fullResponse.length; i += chunkSize) {
      if (signal?.aborted) return;
      onToken(fullResponse.slice(i, i + chunkSize));
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  }
}
