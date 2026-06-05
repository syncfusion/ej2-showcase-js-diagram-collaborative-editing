import {
  HubConnectionBuilder,
  HttpTransportType,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';

export class CollabClient {
  constructor({ environment, eventBus, spinnerView }) {
    this.environment = environment;
    this.eventBus = eventBus;
    this.spinnerView = spinnerView;
    this.connection = null;
    this.roomName = environment.roomName;
    this.sessionId = `user_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    this.clientVersion = 0;
    this.peerSelections = new Map();
    this.userCount = 1;
    this.boundHandlers = new Map();
  }

  async connect() {
    if (this.connection) return;
    this.connection = new HubConnectionBuilder()
      .withUrl(this.environment.signalRUrl, {
        skipNegotiation: false,
        transport: HttpTransportType.WebSockets | HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect([0, 1000, 5000, 30000])
      .configureLogging(LogLevel.Information)
      .build();

    this.registerHandlers(this.connection);
    this.connection.onreconnecting(() => this.eventBus.emit('connectionState', HubConnectionState.Reconnecting));
    this.connection.onreconnected(() => this.eventBus.emit('connectionState', HubConnectionState.Connected));
    this.connection.onclose(() => this.eventBus.emit('connectionState', HubConnectionState.Disconnected));

    this.eventBus.emit('connectionState', HubConnectionState.Connecting);
    this.spinnerView.show();

    let attempt = 0;
    while (this.connection?.state !== HubConnectionState.Connected) {
      try {
        await this.connection.start();
        break;
      } catch (error) {
        attempt += 1;
        const delay = Math.min(30000, 1000 * 2 ** Math.min(attempt, 5));
        console.error('Failed to start SignalR connection:', error);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  async disconnect() {
    if (!this.connection) return;
    this.cleanupHandlers(this.connection);
    await this.connection.stop();
    this.connection = null;
  }

  async broadcastChanges(changes, version, editedElements, selectionBounds, room) {
    if (!this.connection) return;
    await this.connection.send('BroadcastToOtherClients', changes, version, editedElements, selectionBounds, room);
  }

  async selectElements(ids, bounds) {
    if (!this.connection) return;
    await this.connection.invoke('SelectElements', ids, bounds);
  }

  async provideDiagramState(requestId, data) {
    if (!this.connection) return;
    await this.connection.invoke('ProvideDiagramState', requestId, data);
  }

  async broadcastLoadDiagram(data) {
    if (!this.connection || this.connection.state === HubConnectionState.Disconnected) return;
    await this.connection.invoke('ClearSelectionForAll');
    await this.connection.send('LoadDiagram', data);
  }

  registerHandlers(conn) {
    // Prevent any possible duplicates on this connection instance
    this.cleanupHandlers(conn);
    // Lifecycle handlers (set once per connection – they replace if called again)
    // Hub method handlers – stored for .off cleanup
    this.addHandler(conn, 'OnConnectedAsync', async (connId) => {
      if (!connId) return;
      await this.connection.send('JoinDiagram', this.roomName, this.sessionId, null);
      this.eventBus.emit('connectionState', HubConnectionState.Connected);
    });

    this.addHandler(conn, 'ReceiveDataForEj2', (data) => this.eventBus.emit('receiveUpdates', data));
    this.addHandler(conn, 'OnSaveDiagramState', (requestId) => this.eventBus.emit('saveDiagramStateRequested', requestId));
    this.addHandler(conn, 'LoadDiagramData', (remoteData) => this.eventBus.emit('loadDiagramData', remoteData));

    this.addHandler(conn, 'UserJoined', (message) => {
      const id = parseInt(message, 10);
      this.userCount = Math.max(1, this.userCount + 1);
      this.eventBus.emit('userCount', this.userCount);
      this.eventBus.emit('toast', `SF${`0000${id}`.slice(-4)} joined the diagram.`);
    });

    this.addHandler(conn, 'UserLeft', (message) => {
      const id = parseInt(message, 10);
      this.userCount = Math.max(1, this.userCount - 1);
      this.eventBus.emit('userCount', this.userCount);
      this.eventBus.emit('toast', `SF${`0000${id}`.slice(-4)} left the diagram.`);
    });

    this.addHandler(conn, 'ShowConflict', () => {
      this.eventBus.emit('toast', 'You have a conflict. Your changes could not be merged.');
    });

    this.addHandler(conn, 'UpdateVersion', (version) => {
      this.clientVersion = version;
    });

    this.addHandler(conn, 'ReceiveData', (data, serverVersion, evt) => {
      this.clientVersion = serverVersion ?? this.clientVersion;
      this.eventBus.emit('receiveData', { data, serverVersion, evt });
      if (evt) this.eventBus.emit('renderPeerSelectionChanged', evt);
    });

    this.addHandler(conn, 'PeerSelectionChanged', (evt) => {
      if (evt) this.eventBus.emit('renderPeerSelectionChanged', evt);
    });

    this.addHandler(conn, 'PeerSelectionCleared', (evt) => {
      if (!evt) return;
      this.peerSelections.delete(evt.connectionId || '');
      this.eventBus.emit('peerSelectionsChanged');
    });

    this.addHandler(conn, 'ClearAllSelection', () => {
      this.peerSelections.clear();
      this.eventBus.emit('peerSelectionsChanged');
    });

    this.addHandler(conn, 'PeerSelectionsBootstrap', (events) => {
      if (!Array.isArray(events)) return;
      events.forEach((evt) => {
        this.peerSelections.set(evt.connectionId || '', {
          userName: evt.userName || '',
          nodeIds: new Set(evt.elementIds || []),
          selectorBounds: evt.selectorBounds || null,
        });
      });
      this.eventBus.emit('peerSelectionsChanged');
    });

    this.addHandler(conn, 'CurrentUsers', (list) => {
      this.userCount = list?.length || 1;
      this.eventBus.emit('userCount', this.userCount);
      this.spinnerView.hide();
    });
  }

  addHandler(conn, method, handler) {
    const bound = handler.bind(this);
    conn.on(method, bound);
    this.boundHandlers.set(method, bound);
  }

  cleanupHandlers(conn) {
    this.boundHandlers.forEach((handler, method) => {
      conn.off(method, handler);
    });
    this.boundHandlers.clear();
  }
}
