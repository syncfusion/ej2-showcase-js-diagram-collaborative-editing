export class PatchPipeline {
  constructor({ diagramAdapter, eventBus }) {
    this.diagramAdapter = diagramAdapter;
    this.eventBus = eventBus;
    this.lastApplyTimestamp = 0;
    this.remoteQueue = [];
    this.applying = false;
  }

  markLocalApply() {
    this.lastApplyTimestamp = Date.now();
  }

  enqueueRemotePatch(data) {
    this.remoteQueue.push(data);
    this.flushRemoteQueue();
  }

  flushRemoteQueue() {
    if (this.applying || this.remoteQueue.length === 0) return;
    this.applying = true;

    while (this.remoteQueue.length > 0) {
      const data = this.remoteQueue.shift();
      this.diagramAdapter.applyUpdates(data);
      this.lastApplyTimestamp = Date.now();
    }

    this.applying = false;
  }

  shouldSkipReceiveUpdates() {
    return Date.now() - this.lastApplyTimestamp <= 50;
  }
}
