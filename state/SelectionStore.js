const INITIAL_STATE = {
  type: 'none',
  selectedItem: null,
  count: 0,
};

export class SelectionStore {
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
    return {
      ...this.state,
      selectedItem: this.state.selectedItem,
    };
  }

  update(nextState) {
    this.state = {
      ...this.state,
      ...nextState,
    };
    this.notify();
  }

  clear() {
    this.state = { ...INITIAL_STATE };
    this.notify();
  }

  notify() {
    const snapshot = this.getState();
    this.subscribers.forEach((listener) => listener(snapshot));
  }
}
