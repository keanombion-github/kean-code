# Kean Code — Skills Reference

## What Are Skills?

Skills are structured knowledge packages that teach the AI about specific technologies and patterns. When active, their content is injected into the AI's system prompt.

---

## Skill Format

Each skill is a markdown file with: Description, When To Use, Best Practices, Common Patterns, and Anti-Patterns.

---

## Skill 1: TypeScript Strict

- Always enable `strict: true` in tsconfig.
- Never use `any` — use `unknown` + type guards.
- Use explicit return types on public functions.
- Prefer `interface` for object shapes, `type` for unions.
- Use `as const` for literal types.

---

## Skill 2: React Patterns

- Functional components only.
- Use hooks for state and side effects.
- Keep components under 100 lines.
- Co-locate styles with components.
- Extract reusable logic into custom hooks.

---

## Skill 3: VS Code Extension

- Register all disposables in `context.subscriptions`.
- Use `vscode.SecretStorage` for API keys (never plaintext).
- Commands/views must be declared in `package.json` contributes.
- Use `postMessage` for webview ↔ extension communication.
- Always handle "no workspace open" case.

---

## Skill 4: Rate Limiting

### Why It Matters
API providers enforce rate limits. Without handling them, the extension will crash with 429 errors.

### Best Practices
- Track requests per minute per provider.
- Implement exponential backoff on 429 errors.
- Show clear messages when rate limited.
- Queue requests instead of dropping them.
- Warn users when approaching limits.

### Provider Rate Limits

| Provider | Free Tier | Rate Limit | Notes |
|----------|-----------|------------|-------|
| Gemini | ✅ Yes | 15 RPM, 1M tokens/day | Best free option |
| OpenAI | ❌ No | Varies by tier | Pay-per-use |
| Anthropic | ❌ No | Varies by tier | Pay-per-use |
| OpenRouter | ❌ No | Varies by model | Some free models |
| Ollama | ✅ Free | No limit | Local, needs GPU for speed |

### Pattern: Rate Limiter Class
```typescript
class RateLimiter {
  private timestamps: number[] = [];

  constructor(private maxPerMinute: number, private maxRetries: number = 3) {}

  async waitForCapacity(): Promise<void> {
    const now = Date.now();
    this.timestamps = this.timestamps.filter(ts => ts > now - 60_000);
    if (this.timestamps.length >= this.maxPerMinute) {
      const wait = 60_000 - (now - this.timestamps[0]);
      if (wait > 0) await new Promise(r => setTimeout(r, wait));
    }
    this.timestamps.push(Date.now());
  }

  async executeWithRetry<T>(fn: () => Promise<T>): Promise<T> {
    for (let i = 0; i <= this.maxRetries; i++) {
      try {
        await this.waitForCapacity();
        return await fn();
      } catch (err: unknown) {
        if (i < this.maxRetries && err instanceof Error && err.message.includes('429')) {
          await new Promise(r => setTimeout(r, 1000 * Math.pow(2, i)));
          continue;
        }
        throw err;
      }
    }
    throw new Error('Max retries exceeded');
  }
}
```

---

## Skill 5: Error Handling

- Create typed error classes with user-friendly messages.
- Never swallow errors silently.
- Provide actionable messages ("API key invalid. Go to Settings to update it.").
- Use Result types for operations that can fail.

```typescript
class KeanCodeError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly userMessage: string,
    public readonly recoverable: boolean = true
  ) {
    super(message);
  }
}

type Result<T> = { success: true; data: T } | { success: false; error: KeanCodeError };
```

---

## Skill 6: State & Persistence

- Use `context.globalState` for cross-workspace data.
- Use `context.workspaceState` for workspace-specific data.
- Use `context.secrets` for API keys.
- Use JSON files in `globalStorageUri` for large data.
- Never write to user's workspace without permission.
- Debounce saves to avoid excessive I/O.

---

## Skill 7: Token Counting & Cost Awareness

- Estimate tokens: ~1 token ≈ 4 characters.
- Track cumulative usage per session.
- Show token count in UI.
- Warn before sending very large contexts.
- Truncate context intelligently near limits.

---

## Skill 8: Security

- NEVER store API keys in plaintext files.
- NEVER commit API keys to git.
- Use VS Code's `SecretStorage` API.
- Validate all webview inputs (treat as untrusted).
- Sanitize HTML in AI responses before rendering.
- Use Content Security Policy (CSP) in webviews.

---

## Skill 9: Testing

- Unit test providers with mocked HTTP.
- Unit test rate limiter and token counting.
- Use `@vscode/test-electron` for integration tests.
- Mock the `vscode` namespace in unit tests.

---

## Skill 10: Git Conventions

Use conventional commits:
```
feat: add Gemini streaming provider
fix: handle rate limit 429 responses
docs: add skills reference
refactor: extract message formatting
test: add unit tests for rate limiter
chore: update dependencies
```
