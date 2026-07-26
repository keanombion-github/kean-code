import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { vscode } from './vscode';
import './App.css';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
}

const OLLAMA_MODELS = [
  { id: 'qwen3:8b', label: 'Qwen 3 8B', desc: '⭐ Best overall — thinking + coding + reasoning' },
  { id: 'qwen2.5-coder:7b', label: 'Qwen 2.5 Coder 7B', desc: 'Dedicated coding model' },
  { id: 'qwen2.5-coder:14b', label: 'Qwen 2.5 Coder 14B', desc: 'Higher quality coding, needs 16GB RAM' },
  { id: 'deepseek-coder-v2:16b', label: 'DeepSeek Coder V2 16B', desc: 'Strong coding, needs 16GB RAM' },
  { id: 'llama3.2', label: 'Llama 3.2 3B', desc: 'Fast & lightweight general chat' },
  { id: 'codellama:7b', label: 'Code Llama 7B', desc: 'Meta coding model' },
];

const GITHUB_MODELS = [
  { id: 'gpt-4o', label: 'GPT-4o (Free)', desc: '⭐ Best for coding — follows instructions perfectly' },
  { id: 'gpt-4o-mini', label: 'GPT-4o Mini (Free)', desc: 'Faster but less precise' },
  { id: 'Meta-Llama-3.1-405B-Instruct', label: 'Llama 3.1 405B (Free)', desc: 'Massive open-source model' },
  { id: 'Meta-Llama-3.1-70B-Instruct', label: 'Llama 3.1 70B (Free)', desc: 'Fast open-source model' }
];

const GEMINI_MODELS = [
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', desc: 'Standard fast model' },
  { id: 'gemini-2.0-pro-exp-02-05', label: 'Gemini 2.0 Pro', desc: 'Newest reasoning model' },
  { id: 'gemini-1.5-pro-latest', label: 'Gemini 1.5 Pro', desc: 'Stable advanced model' }
];

const CodeBlock = ({ language, code }: { language: string; code: string }) => {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  // Use the language parameter properly for SyntaxHighlighter
  const lang = language.split(':')[0];
  const filePath = language.split(':')[1];

  const handleCopy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const handleRun = () => {
    vscode.postMessage({ type: 'runCommand', command: code });
    setSaved(true); // Re-using saved state for visual feedback
    setTimeout(() => setSaved(false), 2000);
  };

  const handleReview = () => {
    if (filePath) {
      vscode.postMessage({ type: 'showDiff', filePath });
    }
  };

  const isTerminalCommand = ['bash', 'shell', 'powershell', 'cmd'].includes(lang.toLowerCase());



  if (filePath) {
    return (
      <div className="file-edit-badge" onClick={handleReview} title={filePath}>
        <div className="file-edit-info">
          <span className="file-edit-icon">{lang.toUpperCase().slice(0, 2)}</span>
          <span className="file-edit-name">{filePath.split('/').pop()}</span>
        </div>
        <div className="file-edit-action">🔍 Review</div>
      </div>
    );
  }

  return (
    <div className="code-block-wrapper">
      <div className="code-block-header">
        <span className="code-lang">{lang}</span>
        <div className="code-actions">
          {isTerminalCommand && (
            <button className="copy-btn save-btn" onClick={handleRun}>
              {saved ? '✓ Sent' : '▶️ Run'}
            </button>
          )}
          <button className="copy-btn" onClick={handleCopy}>
            {copied ? '✓ Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <SyntaxHighlighter
        language={lang || 'text'}
        style={vscDarkPlus}
        wrapLongLines={true}
        customStyle={{
          margin: 0,
          borderRadius: '0 0 6px 6px',
          fontSize: '12px',
          background: '#1e1e1e',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word'
        }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
};

// Markdown renderer using the custom code block
const MarkdownContent = ({ content }: { content: string }) => (
  <ReactMarkdown
    remarkPlugins={[remarkGfm]}
    components={{
      // Prevent react-markdown's default <pre> from wrapping our CodeBlock
      pre({ children }) {
        return <>{children}</>;
      },
      code({ node, inline, className, children, ...props }: any) {
        const match = /language-([\w\-:\/\.]+)/.exec(className || '');
        // Fix: Array.isArray join preserves newlines; String() joins with commas
        const raw = Array.isArray(children) ? children.join('') : String(children);
        const codeString = raw.replace(/\n$/, '');
        if (!inline && match) {
          return (
            <CodeBlock
              language={match[1]}
              code={codeString}
            />
          );
        } else if (!inline && codeString.includes('\n')) {
           return (
            <CodeBlock
              language="text"
              code={codeString}
            />
          );
        }
        return <code className="inline-code" {...props}>{children}</code>;
      },
    }}
  >
    {content}
  </ReactMarkdown>
);

function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isWaiting, setIsWaiting] = useState(false);
  const [selectedModel, setSelectedModel] = useState('qwen3:8b');
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [sessions, setSessions] = useState<{id: string, title: string, updatedAt: number}[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-expand textarea without flicker
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + 'px';
    }
  }, [inputValue]);
  const [provider, setProvider] = useState<'ollama' | 'gemini' | 'github'>('github');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const endOfMessagesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Only auto-scroll to bottom when user sends a new message
    if (isWaiting) {
      endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isWaiting]);

  useEffect(() => {
    // Notify extension we are ready to receive history
    vscode.postMessage({ type: 'webviewReady' });

    const handleMessage = (event: MessageEvent) => {
      const message = event.data;
      switch (message.type) {
        case 'loadState':
          if (message.messages) {
            setMessages(message.messages.map((msg: any) => ({
              id: Date.now().toString() + Math.random(),
              role: msg.role,
              content: msg.content
            })));
          }
          if (message.sessions) setSessions(message.sessions);
          if (message.currentSessionId) setCurrentSessionId(message.currentSessionId);
          if (message.geminiApiKey !== undefined) setGeminiApiKey(message.geminiApiKey);
          if (message.githubToken !== undefined) setGithubToken(message.githubToken);
          if (message.provider !== undefined) setProvider(message.provider);
          break;

        case 'assistantMessage':
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            role: 'assistant',
            content: message.content
          }]);
          setIsWaiting(false);
          break;

        case 'assistantMessageToken':
          setMessages(prev => {
            const last = prev[prev.length - 1];
            if (last && last.role === 'assistant' && last.isStreaming) {
              return [...prev.slice(0, -1), { ...last, content: last.content + message.token }];
            }
            return [...prev, { id: Date.now().toString(), role: 'assistant', content: message.token, isStreaming: true }];
          });
          break;

        case 'assistantMessageDone':
          setMessages(prev => {
            const last = prev[prev.length - 1];
            if (last && last.role === 'assistant') {
              return [...prev.slice(0, -1), { ...last, content: message.fullResponse || last.content, isStreaming: false }];
            }
            return prev;
          });
          setIsWaiting(false);
          break;

        case 'assistantMessageError': {
          let friendlyError = message.content;
          if (friendlyError.includes('429') || friendlyError.toLowerCase().includes('quota')) {
            friendlyError = "⚠️ **Quota Limit Reached**\n\nYou have reached the API rate limit for this provider. Please wait a few minutes or switch to a different provider in the settings.";
          } else if (friendlyError.includes('401') || friendlyError.toLowerCase().includes('unauthorized')) {
            friendlyError = "⚠️ **Unauthorized**\n\nYour API key appears to be invalid or missing the correct permissions. Please double-check your key in the settings.";
          } else if (friendlyError.includes('404')) {
            friendlyError = "⚠️ **Model Not Found**\n\nThis specific model might be deprecated or unavailable for your API key. Please choose a different model from the dropdown.";
          } else {
             friendlyError = `❌ **Error:**\n\`\`\`text\n${friendlyError}\n\`\`\``;
          }
          
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            role: 'assistant',
            content: friendlyError
          }]);
          setIsWaiting(false);
          break;
        }
        case 'sessionChanged':
          setMessages(message.messages.map((msg: any) => ({ 
            id: Date.now().toString() + Math.random(),
            role: msg.role, 
            content: msg.content 
          })));
          setSessions(message.sessions);
          setCurrentSessionId(message.currentSessionId);
          setIsWaiting(false);
          break;
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isWaiting) return;

    const userContent = inputValue.trim();
    setMessages(prev => [...prev, { id: Date.now().toString(), role: 'user', content: userContent }]);
    setInputValue('');
    setIsWaiting(true);

    vscode.postMessage({ type: 'userMessage', content: userContent, model: selectedModel, provider, geminiApiKey, githubToken });
  };

  const handleStop = () => {
    vscode.postMessage({ type: 'stopGeneration' });
    setIsWaiting(false);
  };

  const handleNewSession = () => {
    vscode.postMessage({ type: 'newSession' });
    setShowHistory(false);
  };

  const handleSwitchSession = (sessionId: string) => {
    vscode.postMessage({ type: 'switchSession', sessionId });
    setShowHistory(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  };

  let currentModelLabel = OLLAMA_MODELS.find(m => m.id === selectedModel)?.label || selectedModel;
  if (provider === 'github') {
    currentModelLabel = GITHUB_MODELS.find(m => m.id === selectedModel)?.label || selectedModel;
  } else if (provider === 'gemini') {
    currentModelLabel = GEMINI_MODELS.find(m => m.id === selectedModel)?.label || selectedModel;
  }

  useEffect(() => {
    if (provider === 'github' && !GITHUB_MODELS.some(m => m.id === selectedModel)) {
      setSelectedModel(GITHUB_MODELS[0].id);
    } else if (provider === 'gemini' && !GEMINI_MODELS.some(m => m.id === selectedModel)) {
      setSelectedModel(GEMINI_MODELS[0].id);
    } else if (provider === 'ollama' && !OLLAMA_MODELS.some(m => m.id === selectedModel)) {
      setSelectedModel(OLLAMA_MODELS[0].id);
    }
  }, [provider]);

  return (
    <div className="chat-container" onClick={() => { setShowModelPicker(false); }}>
      <header className="toolbar">
        <div className="toolbar-left">
          <button className="icon-btn" title="History" onClick={(e) => { e.stopPropagation(); setShowHistory(!showHistory); }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
          <span className="toolbar-title">Kean Code</span>
        </div>
        <div className="toolbar-actions">
          <button className="icon-btn" title="New Chat" onClick={handleNewSession}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <button className="icon-btn" title="Settings" onClick={(e) => { e.stopPropagation(); setShowSettings(s => !s); }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </button>
        </div>
      </header>

      {showSettings && (
        <div className="settings-panel" onClick={e => e.stopPropagation()}>
          <div className="settings-section">
            <label className="settings-label">Provider</label>
            <div className="settings-toggle">
              <button className={`toggle-btn ${provider === 'github' ? 'active' : ''}`} onClick={() => { setProvider('github'); vscode.postMessage({ type: 'saveSettings', provider: 'github' }); }}>🐙 GitHub Models (Free)</button>
              <button className={`toggle-btn ${provider === 'gemini' ? 'active' : ''}`} onClick={() => { setProvider('gemini'); vscode.postMessage({ type: 'saveSettings', provider: 'gemini' }); }}>✨ Gemini (Cloud)</button>
              <button className={`toggle-btn ${provider === 'ollama' ? 'active' : ''}`} onClick={() => { setProvider('ollama'); vscode.postMessage({ type: 'saveSettings', provider: 'ollama' }); }}>🖥️ Ollama (Local)</button>
            </div>
          </div>
          {provider === 'github' && (
            <div className="settings-section">
              <label className="settings-label">GitHub Token</label>
              <input type="text" className="settings-input" placeholder="Paste your GitHub PAT here..." value={githubToken} onChange={e => { setGithubToken(e.target.value); vscode.postMessage({ type: 'saveSettings', githubToken: e.target.value }); }} />
              <span className="settings-hint">Free at <span className="link-btn" onClick={() => vscode.postMessage({ type: 'openUrl', url: 'https://github.com/settings/tokens?type=beta' })}>github.com/settings/tokens</span></span>
            </div>
          )}
          {provider === 'gemini' && (
            <div className="settings-section">
              <label className="settings-label">Gemini API Key</label>
              <input type="text" className="settings-input" placeholder="Paste your API key here..." value={geminiApiKey} onChange={e => { setGeminiApiKey(e.target.value); vscode.postMessage({ type: 'saveSettings', geminiApiKey: e.target.value }); }} />
              <span className="settings-hint">Free at <span className="link-btn" onClick={() => vscode.postMessage({ type: 'openUrl', url: 'https://aistudio.google.com/apikey' })}>aistudio.google.com</span></span>
            </div>
          )}
        </div>
      )}

      {showHistory && (
        <div className="history-panel">
          <div className="history-header">
            <h3>Chat History</h3>
            <button className="icon-btn" onClick={() => setShowHistory(false)}>✕</button>
          </div>
          <button className="new-chat-btn" onClick={handleNewSession}>+ New Chat</button>
          <div className="history-list">
            {sessions.map(session => (
              <div 
                key={session.id} 
                className={`history-item ${session.id === currentSessionId ? 'active' : ''}`}
                onClick={() => handleSwitchSession(session.id)}
              >
                <span className="history-title">{session.title}</span>
                <span className="history-date">{new Date(session.updatedAt).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="messages-area">
        {messages.length === 0 && (
          <div className="empty-state">
            <div className="kc-logo">KC</div>
            <p className="empty-tagline">Kean Code is an AI coding assistant. Ask it to build features, fix bugs, or explain your codebase.</p>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`message-row ${msg.role}`}>
            {msg.role === 'assistant' && <div className="avatar avatar-ai">KC</div>}
            <div className={`message-bubble ${msg.role}`}>
              <MarkdownContent content={msg.content} />
              {msg.isStreaming && <span className="cursor-blink">▋</span>}
            </div>
          </div>
        ))}

        {isWaiting && messages.length > 0 && messages[messages.length - 1].role === 'user' && (
          <div className="message-row assistant">
            <div className="avatar avatar-ai">KC</div>
            <div className="loading-dots">
              <span></span><span></span><span></span>
            </div>
          </div>
        )}
        <div ref={endOfMessagesRef} />
      </div>

      <div className="input-area" onClick={e => e.stopPropagation()}>
        <form onSubmit={handleSubmit}>
          <textarea
            ref={textareaRef}
            className="chat-input"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message... (Enter to send, Shift+Enter for new line)"
            rows={1}
            disabled={isWaiting}
          />
          <div className="input-bottom-row">
            <button type="button" className="model-selector-btn" onClick={(e) => { e.stopPropagation(); setShowModelPicker(p => !p); }}>
              {provider === 'ollama' ? `🖥️ ${currentModelLabel}` : provider === 'github' ? `🐙 ${currentModelLabel}` : `✨ ${currentModelLabel}`}
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="6 9 12 15 18 9"/></svg>
            </button>

            <div className="action-btns">
              {isWaiting && (
                <button type="button" className="stop-btn" onClick={handleStop} title="Stop generation">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>
                  Stop
                </button>
              )}
              <button type="submit" className="send-btn" disabled={!inputValue.trim() || isWaiting} title="Send">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
              </button>
            </div>
          </div>
        </form>

        {(showModelPicker) && (
          <div className="model-picker-dropdown" onClick={e => e.stopPropagation()}>
            {(provider === 'ollama' ? OLLAMA_MODELS : provider === 'github' ? GITHUB_MODELS : GEMINI_MODELS).map((m) => (
              <button key={m.id} className={`model-option ${selectedModel === m.id ? 'active' : ''}`} onClick={() => { setSelectedModel(m.id); setShowModelPicker(false); }}>
                <span className="model-name">{m.label}</span>
                <span className="model-desc">{m.desc}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
