const INITIAL_STATE = {
  isUndoEnabled: false,
  isRedoEnabled: false,
  isCutEnabled: false,
  isCopyEnabled: false,
  isPasteEnabled: false,
  isGroupEnabled: false,
  isUngroupEnabled: false,
};

export class ToolbarStore {
  constructor() {
    this.state = { ...INITIAL_STATE };
    this.subscribers = new Set();
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    listener(this.getState());
    return () => this.subscribers.delete(listener);
  }

  getState() {
    return { ...this.state };
  }

  update(partial) {
    this.state = {
      ...this.state,
      ...partial,
    };
    this.notify();
  }

  reset() {
    this.state = { ...INITIAL_STATE };
    this.notify();
  }

  enablePasteOnce() {
    if (!this.state.isPasteEnabled) {
      this.update({ isPasteEnabled: true });
    }
  }

  notify() {
    const snapshot = this.getState();
    this.subscribers.forEach((listener) => listener(snapshot));
  }
}
