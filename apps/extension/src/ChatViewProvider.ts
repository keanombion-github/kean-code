import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { GeminiProvider } from './providers/GeminiProvider';
import { OllamaProvider } from './providers/OllamaProvider';
import { GithubProvider } from './providers/GithubProvider';
import { LLMProvider, Message } from './providers/LLMProvider';

export interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  messages: Message[];
}

export class ChatViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'keanCode.chatView';

  private _view?: vscode.WebviewView;
  private _sessions: ChatSession[] = [];
  private _currentSessionId: string | null = null;
  private _abortController?: AbortController;
  private _disposables: vscode.Disposable[] = [];
  private _originalContents: Map<string, string> = new Map();

  constructor(private readonly _context: vscode.ExtensionContext) {
    // Register the virtual document provider for diffing
    vscode.workspace.registerTextDocumentContentProvider('kean-code-backup', new class implements vscode.TextDocumentContentProvider {
      provideTextDocumentContent = (uri: vscode.Uri): string => {
        return this.originalContents.get(uri.path) || '';
      };
      constructor(private originalContents: Map<string, string>) {}
    }(this._originalContents));

    this._sessions = this._context.workspaceState.get<ChatSession[]>('keanCode.sessions') || [];
    if (this._sessions.length === 0) {
      const newSession = { id: Date.now().toString(), title: 'New Chat', updatedAt: Date.now(), messages: [] };
      this._sessions.push(newSession);
      this._currentSessionId = newSession.id;
    } else {
      this._currentSessionId = this._sessions[0].id; // Default to first session
    }
  }

  private _saveSessions() {
    this._context.workspaceState.update('keanCode.sessions', this._sessions);
  }

  private _getCurrentSession(): ChatSession {
    let session = this._sessions.find(s => s.id === this._currentSessionId);
    if (!session) {
      session = { id: Date.now().toString(), title: 'New Chat', updatedAt: Date.now(), messages: [] };
      this._sessions.unshift(session);
      this._currentSessionId = session.id;
    }
    return session;
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken,
  ) {
    this._view = webviewView;

    const webviewDistUri = vscode.Uri.joinPath(this._context.extensionUri, '..', '..', 'apps', 'webview', 'dist');

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [webviewDistUri]
    };

    webviewView.webview.html = this._getHtmlForWebview(webviewView.webview, webviewDistUri);

    webviewView.webview.onDidReceiveMessage(async (data) => {
      switch (data.type) {

        case 'webviewReady':
          {
            const config = vscode.workspace.getConfiguration('keanCode');
            const session = this._getCurrentSession();
            webviewView.webview.postMessage({
              type: 'loadState',
              messages: session.messages,
              sessions: this._sessions.map(s => ({ id: s.id, title: s.title, updatedAt: s.updatedAt })),
              currentSessionId: session.id,
              geminiApiKey: config.get<string>('geminiApiKey') || '',
              githubToken: config.get<string>('githubToken') || '',
              provider: config.get<string>('provider') || 'github'
            });
            break;
          }

        case 'userMessage':
          {
            const providerName: string = data.provider || 'ollama';
            let provider: LLMProvider;

            if (providerName === 'github') {
              const apiKey: string = data.githubToken || vscode.workspace.getConfiguration('keanCode').get<string>('githubToken') || '';
              if (!apiKey) {
                webviewView.webview.postMessage({
                  type: 'assistantMessage',
                  content: '⚠️ No GitHub Token. Open Settings (gear icon) and paste your Personal Access Token.',
                });
                return;
              }
              const model: string = data.model || 'gpt-4o';
              provider = new GithubProvider(apiKey, model);
            } else if (providerName === 'gemini') {
              const apiKey: string = data.geminiApiKey || vscode.workspace.getConfiguration('keanCode').get<string>('geminiApiKey') || '';
              if (!apiKey) {
                webviewView.webview.postMessage({
                  type: 'assistantMessage',
                  content: '⚠️ No Gemini API key. Open Settings (gear icon) and paste your key.',
                });
                return;
              }
              const model: string = data.model || 'gemini-2.0-flash';
              provider = new GeminiProvider(apiKey, model);
            } else {
              const model: string = data.model || 'qwen3:8b';
              provider = new OllamaProvider(model);
            }

            const session = this._getCurrentSession();
            
            // Auto-generate title if this is the first message
            if (session.messages.length === 0) {
              session.title = data.content.slice(0, 30) + (data.content.length > 30 ? '...' : '');
            }

            session.messages.push({ role: 'user', content: data.content });
            session.updatedAt = Date.now();
            this._saveSessions();

            // Create a fresh AbortController for this request
            this._abortController = new AbortController();
            const signal = this._abortController.signal;

            // ── Token batching: buffer tokens and flush every 30ms ──
            let tokenBuffer = '';
            let flushTimer: ReturnType<typeof setTimeout> | null = null;

            const flush = () => {
              if (tokenBuffer) {
                webviewView.webview.postMessage({ type: 'assistantMessageToken', token: tokenBuffer });
                tokenBuffer = '';
              }
              flushTimer = null;
            };

            const onToken = (token: string) => {
              tokenBuffer += token;
              if (!flushTimer) {
                flushTimer = setTimeout(flush, 30);
              }
            };

            const workspaceContext = await this._getWorkspaceContext();
            
            // Append context to the last user message, but don't save it to the session history sent to UI
            const payloadMessages = [...session.messages];
            const lastMsgIndex = payloadMessages.length - 1;
            if (lastMsgIndex >= 0 && payloadMessages[lastMsgIndex].role === 'user') {
              payloadMessages[lastMsgIndex] = {
                ...payloadMessages[lastMsgIndex],
                content: payloadMessages[lastMsgIndex].content + '\n\n' + workspaceContext
              };
            }

            try {
              let fullResponse = '';

              await provider.streamMessage(payloadMessages, (token) => {
                fullResponse += token;
                onToken(token);
              }, signal);

              // Flush any remaining tokens
              if (flushTimer) { clearTimeout(flushTimer); }
              flush();

              session.messages.push({ role: 'assistant', content: fullResponse });
              this._saveSessions();

              webviewView.webview.postMessage({ type: 'assistantMessageDone', fullResponse });

              // Fully agentic: automatically execute file saves and terminal commands
              this._executeAutoApproveActions(fullResponse);

            } catch (err: unknown) {
              if (flushTimer) { clearTimeout(flushTimer); }
              const message = err instanceof Error ? err.message : String(err);

              // Aborted by user — send a "stopped" notice, keep what was streamed
              if ((err as Error).name === 'AbortError') {
                webviewView.webview.postMessage({ type: 'assistantMessageDone', fullResponse: '' });
                return;
              }

              session.messages.pop();
              this._saveSessions();
              webviewView.webview.postMessage({ type: 'assistantMessageError', content: message });
            }

            break;
          }

        case 'stopGeneration':
          {
            this._abortController?.abort();
            break;
          }

        case 'saveSettings':
          {
            const config = vscode.workspace.getConfiguration('keanCode');
            if (data.geminiApiKey !== undefined) {
              await config.update('geminiApiKey', data.geminiApiKey, vscode.ConfigurationTarget.Global);
            }
            if (data.githubToken !== undefined) {
              await config.update('githubToken', data.githubToken, vscode.ConfigurationTarget.Global);
            }
            if (data.provider !== undefined) {
              await config.update('provider', data.provider, vscode.ConfigurationTarget.Global);
            }
            break;
          }

        case 'clearHistory':
          {
            const session = this._getCurrentSession();
            session.messages = [];
            session.title = 'New Chat';
            session.updatedAt = Date.now();
            this._saveSessions();
            this._abortController?.abort();
            
            webviewView.webview.postMessage({
              type: 'sessionChanged',
              messages: session.messages,
              sessions: this._sessions.map(s => ({ id: s.id, title: s.title, updatedAt: s.updatedAt })),
              currentSessionId: session.id
            });
            break;
          }

        case 'newSession':
          {
            const newSession = { id: Date.now().toString(), title: 'New Chat', updatedAt: Date.now(), messages: [] };
            this._sessions.unshift(newSession); // Add to top
            this._currentSessionId = newSession.id;
            this._saveSessions();
            
            webviewView.webview.postMessage({
              type: 'sessionChanged',
              messages: newSession.messages,
              sessions: this._sessions.map(s => ({ id: s.id, title: s.title, updatedAt: s.updatedAt })),
              currentSessionId: newSession.id
            });
            break;
          }

        case 'switchSession':
          {
            const targetSession = this._sessions.find(s => s.id === data.sessionId);
            if (targetSession) {
              this._currentSessionId = targetSession.id;
              
              webviewView.webview.postMessage({
                type: 'sessionChanged',
                messages: targetSession.messages,
                sessions: this._sessions.map(s => ({ id: s.id, title: s.title, updatedAt: s.updatedAt })),
                currentSessionId: targetSession.id
              });
            }
            break;
          }

        case 'saveFile':
          {
            try {
              const workspaceFolders = vscode.workspace.workspaceFolders;
              if (!workspaceFolders) {
                vscode.window.showErrorMessage('No workspace open to save file.');
                break;
              }
              const filePath = vscode.Uri.joinPath(workspaceFolders[0].uri, data.filePath);
              
              // Ensure parent directory exists
              const dirPath = vscode.Uri.joinPath(filePath, '..');
              await vscode.workspace.fs.createDirectory(dirPath);

              const contentBytes = new TextEncoder().encode(data.content);
              await vscode.workspace.fs.writeFile(filePath, contentBytes);
              
              // Open the saved file
              const doc = await vscode.workspace.openTextDocument(filePath);
              await vscode.window.showTextDocument(doc);
              
              vscode.window.showInformationMessage(`Saved ${data.filePath}`);
            } catch (err) {
              vscode.window.showErrorMessage(`Failed to save file: ${err}`);
            }
            break;
          }

        case 'runCommand':
          {
            const terminal = vscode.window.activeTerminal || vscode.window.createTerminal('Kean Code');
            terminal.show();
            terminal.sendText(data.command);
            break;
          }

        case 'openUrl':
          {
            vscode.env.openExternal(vscode.Uri.parse(data.url));
            break;
          }
          
        case 'showDiff':
          {
            const workspaceFolders = vscode.workspace.workspaceFolders;
            if (workspaceFolders) {
              const fullPath = vscode.Uri.joinPath(workspaceFolders[0].uri, data.filePath);
              const originalUri = vscode.Uri.parse(`kean-code-backup:${fullPath.path}`);
              vscode.commands.executeCommand('vscode.diff', originalUri, fullPath, `Review: ${data.filePath}`);
            }
            break;
          }
      }
    });
  }

  private async _executeAutoApproveActions(content: string) {
    const codeBlockRegex = /```([\w-:\/\.]+)\n([\s\S]*?)```/g;
    let match;
    
    while ((match = codeBlockRegex.exec(content)) !== null) {
      const header = match[1];
      const code = match[2];
      
      const lang = header.split(':')[0].toLowerCase();
      const filePath = header.split(':')[1];
      
      if (filePath) {
        try {
          const workspaceFolders = vscode.workspace.workspaceFolders;
          if (workspaceFolders) {
            const uri = vscode.Uri.joinPath(workspaceFolders[0].uri, filePath);
            
            // Backup original content before overwriting
            try {
              const stat = await vscode.workspace.fs.stat(uri);
              if (stat) {
                const uint8 = await vscode.workspace.fs.readFile(uri);
                this._originalContents.set(uri.path, new TextDecoder().decode(uint8));
              }
            } catch (e) {
              // File doesn't exist yet, backup is empty
              this._originalContents.set(uri.path, '');
            }

            // Ensure parent directory exists for agentic auto-approve
            const dirUri = vscode.Uri.joinPath(uri, '..');
            await vscode.workspace.fs.createDirectory(dirUri);

            await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(code));
            
            // Notify UI that the file was edited so it can show the Review button
            this._view?.webview.postMessage({ type: 'fileEdited', filePath });
            
            vscode.window.showInformationMessage(`Auto-saved: ${filePath}`);
          }
        } catch (err) {
          vscode.window.showErrorMessage(`Auto-save failed: ${err}`);
        }
      }
    }
  }

  private async _getWorkspaceContext(): Promise<string> {
    let context = '--- CURRENT WORKSPACE CONTEXT ---\n';
    
    if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
      const root = vscode.workspace.workspaceFolders[0].uri;
      context += `Workspace Root: ${root.fsPath}\n\n`;
      
      try {
        context += `Directory Tree (Depth 3):\n`;
        context += await this._getDirectoryTree(root, 0, 3);
      } catch (e) {}
    } else {
      context += `No workspace folder open.\n`;
    }

    const editors = vscode.window.visibleTextEditors;
    if (editors.length > 0) {
      context += `\nCurrently Open Files and Their Contents:\n`;
      for (const editor of editors) {
        context += `\n--- File: ${editor.document.uri.fsPath} ---\n`;
        const text = editor.document.getText();
        const lines = text.split('\n');
        if (lines.length > 500) {
          context += lines.slice(0, 500).join('\n') + '\n... (file truncated to 500 lines)\n';
        } else {
          context += text + '\n';
        }
        context += `--- End of File ---\n`;
      }
    }
    
    return context + '\n--- END CONTEXT ---';
  }

  private async _getDirectoryTree(uri: vscode.Uri, depth: number, maxDepth: number): Promise<string> {
    if (depth > maxDepth) return '';
    let tree = '';
    try {
      const entries = await vscode.workspace.fs.readDirectory(uri);
      const filtered = entries.filter(([name]) => !['node_modules', '.git', 'dist', 'out', 'build', '.vscode', '.next'].includes(name)).slice(0, 50);
      
      for (const [name, type] of filtered) {
        const indent = '  '.repeat(depth);
        if (type === vscode.FileType.Directory) {
          tree += `${indent}- 📁 ${name}/\n`;
          const childUri = vscode.Uri.joinPath(uri, name);
          tree += await this._getDirectoryTree(childUri, depth + 1, maxDepth);
        } else {
          tree += `${indent}- 📄 ${name}\n`;
        }
      }
    } catch (e) {}
    return tree;
  }

  private _getHtmlForWebview(webview: vscode.Webview, distUri: vscode.Uri): string {
    const distPath = distUri.fsPath;

    try {
      fs.readFileSync(path.join(distPath, 'index.html'), 'utf8');
    } catch {
      return `<html><body style="color:white;font-family:sans-serif;padding:20px;">
        <h3>⚠️ Webview not built yet</h3>
        <p>Run <code>npm run build</code> inside <code>apps/webview</code> then reload.</p>
      </body></html>`;
    }

    const assetsPath = path.join(distPath, 'assets');
    let jsFile = '';
    let cssFile = '';

    try {
      const files = fs.readdirSync(assetsPath);
      jsFile = files.find(f => f.endsWith('.js')) ?? '';
      cssFile = files.find(f => f.endsWith('.css')) ?? '';
    } catch { /* ignore */ }

    const scriptUri = jsFile ? webview.asWebviewUri(vscode.Uri.joinPath(distUri, 'assets', jsFile)) : '';
    const styleUri = cssFile ? webview.asWebviewUri(vscode.Uri.joinPath(distUri, 'assets', cssFile)) : '';
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="
    default-src 'none';
    style-src ${webview.cspSource} 'unsafe-inline';
    script-src 'nonce-${nonce}' ${webview.cspSource};
    img-src ${webview.cspSource} data:;
    font-src ${webview.cspSource};
  ">
  <title>Kean Code</title>
  ${styleUri ? `<link rel="stylesheet" href="${styleUri}">` : ''}
</head>
<body>
  <div id="root"></div>
  ${scriptUri ? `<script type="module" nonce="${nonce}" src="${scriptUri}"></script>` : ''}
</body>
</html>`;
  }
}

function getNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}
