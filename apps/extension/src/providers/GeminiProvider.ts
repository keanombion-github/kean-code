import { GoogleGenerativeAI } from '@google/generative-ai';
import { LLMProvider, Message } from './LLMProvider';
import { SYSTEM_PROMPT } from '../prompts/systemPrompt';


export class GeminiProvider implements LLMProvider {
  name = 'Gemini';
  private genAI: GoogleGenerativeAI;
  private model: string;

  constructor(apiKey: string, model: string = 'gemini-2.0-flash') {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = model;
  }

  async sendMessage(messages: Message[]): Promise<string> {
    const model = this.genAI.getGenerativeModel({ model: this.model, systemInstruction: SYSTEM_PROMPT });
    const prompt = this.formatMessages(messages);
    
    const result = await model.generateContent(prompt);
    const response = await result.response;
    return response.text();
  }

  async streamMessage(
    messages: Message[],
    onToken: (token: string) => void,
    signal?: AbortSignal
  ): Promise<void> {
    const model = this.genAI.getGenerativeModel({ model: this.model, systemInstruction: SYSTEM_PROMPT });
    const prompt = this.formatMessages(messages);

    const result = await model.generateContentStream(prompt);
    
    for await (const chunk of result.stream) {
      if (signal?.aborted) {
        const error = new Error('Aborted by user');
        error.name = 'AbortError';
        throw error;
      }
      const chunkText = chunk.text();
      onToken(chunkText);
    }
  }

  private formatMessages(messages: Message[]): string {
    // Basic formatting for MVP. In a real app, we'd use the Chat API natively.
    return messages.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n\n') + '\n\nASSISTANT: ';
  }
}
