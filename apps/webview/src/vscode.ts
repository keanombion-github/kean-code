// This file provides a typed wrapper around the VS Code Webview API

declare global {
  interface Window {
    acquireVsCodeApi(): {
      postMessage(message: any): void;
      getState(): any;
      setState(state: any): void;
    };
  }
}

class VSCodeAPIWrapper {
  private readonly vsCodeApi: ReturnType<typeof window.acquireVsCodeApi> | undefined;

  constructor() {
    // Check if we are running in VS Code or in a regular browser (dev mode)
    if (typeof window.acquireVsCodeApi === 'function') {
      this.vsCodeApi = window.acquireVsCodeApi();
    }
  }

  public postMessage(message: unknown) {
    if (this.vsCodeApi) {
      this.vsCodeApi.postMessage(message);
    } else {
      console.log('Would post message to VS Code:', message);
    }
  }

  public getState(): unknown {
    if (this.vsCodeApi) {
      return this.vsCodeApi.getState();
    } else {
      const state = localStorage.getItem('vscodeState');
      return state ? JSON.parse(state) : undefined;
    }
  }

  public setState<T>(newState: T) {
    if (this.vsCodeApi) {
      this.vsCodeApi.setState(newState);
    } else {
      localStorage.setItem('vscodeState', JSON.stringify(newState));
    }
  }
}

export const vscode = new VSCodeAPIWrapper();
