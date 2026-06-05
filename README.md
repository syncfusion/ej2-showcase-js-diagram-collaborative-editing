# JavaScript Collaborative Diagram Editor (Syncfusion EJ2 + SignalR)

![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-F7DF1E?logo=javascript&logoColor=black)
![Syncfusion EJ2](https://img.shields.io/badge/Syncfusion-EJ2%20Diagram-5C2D91)
![SignalR](https://img.shields.io/badge/SignalR-Realtime-5C2D91)
![Webpack](https://img.shields.io/badge/Webpack-5%2B-1C78C0?logo=webpack&logoColor=white)

A fully interactive, real‑time **collaborative diagram editor** built with **vanilla JavaScript**, powered by **Syncfusion EJ2 Diagram** for rich visual editing and **SignalR** for live multi-user synchronization. This project demonstrates how to design a shared editing experience where multiple users can simultaneously create, modify, and annotate diagrams—complete with peer selection highlights and instant updates.

---

## **Why Use This JavaScript Collaborative Diagram Editor?**

### **1. Collaborate Instantly With Your Team**

Multiple users can work on the same diagram at the same time—creating, editing, and selecting elements collaboratively with real‑time updates reflected across all connected clients.

### **2. Build Diagrams Faster With a Powerful Editor**

Drag‑and‑drop shapes, connectors, undo/redo, and a polished UI help users create professional diagrams quickly and effortlessly.

### **3. Stay in Sync Across All Devices**

SignalR ensures updates are delivered instantly and reliably.

### **4. Save, Load, and Revisit Your Work Easily**

Export or import diagrams as JSON, download images, or print your diagram—giving users full control over saving and sharing their work.

### **5. Works Out of the Box and Easy to Extend**

The codebase is clean, modular, and developer‑friendly, making it easy to customize tools, shapes, collaboration rules, and UI components for your own product needs.

---

## Quick Navigation:
[Demo](#demo)  •  [Features](#features)  •  [Architecture](#architecture)  •  
[Prerequisites](#prerequisites)  •  [Getting Started](#getting-started)  •  [Usage](#usage)  •  
[Collaboration: JavaScript Implementation](#collaboration-javascript-implementation)  •   [Server Hub (Minimal)](#server-hub-minimal)  •  [Events & Message Flow](#events--message-flow)  •  
[Manual Validation](#manual-validation-checklist)  •  [Contributing](#contributing)  •  [License](#license)

---

## Demo
[Live Demo](https://ej2.syncfusion.com/showcase/javascript/collaborativediagramediting/)

![Collaborative Diagram Editor](./images/collab-editor.png)

---

## Features

- ✔️ Real‑time collaboration powered with **SignalR** and **WebSockets**.
- ✔️ Built using Syncfusion EJ2 Diagram with full editing capabilities
- ✔️ Peer‑selection highlighting with user badges
- ✔️ JSON import/export, image export, printing
- ✔️ Keyboard shortcuts
- ✔️ Customizable symbol palette with grouped shapes
- ✔️ Framework-agnostic vanilla JavaScript implementation

---

## Architecture

### Collaboration Flow (Sequence Diagram)

![Collaborative Sequence Diagram](./images/collab-changes-flow.png)

## Application Architecture
The application follows a modular, event-driven architecture with clear separation of concerns:

```
AppShell (Composition Root)
    ├── EventBus (Event Channel - Central)
    ├── DiagramAdapter (Syncfusion EJ2 Bridge)
    ├── DiagramFacade (Unified Editing API)
    ├── CollabClient (SignalR Handler)
    ├── PatchPipeline (Remote Patch Queue)
    ├── PeerSelectionManager (Peer State)
    ├── PeerOverlayRenderer (Visual Overlays)
    ├── Views (UI Components)
    │   ├── ToolbarView
    │   ├── PropertyPanelsView
    │   ├── SymbolPaletteView
    │   ├── SpinnerView
    │   └── ToastView
    └── Stores (State Management)
        ├── SelectionStore
        └── ToolbarStore
```
---

### Collaboration Flow

1. **Local Change**: User edits diagram → `historyChange` event
2. **Extract Delta**: `DiagramAdapter.extractUpdates()` computes EJ2 deltas
3. **Broadcast**: `CollabClient.broadcastChanges()` sends to SignalR Hub
4. **Queue Remote**: `PatchPipeline` receives and queues remote patches
5. **Apply Update**: `DiagramAdapter.applyUpdates()` applies changes
6. **Render Peers**: `PeerOverlayRenderer` updates selection badges

---

## Prerequisites

- **Node.js** 18+ and **npm** 9+
- **.NET SDK** 8.0+ (for hosting your own SignalR Hub)
- A **Syncfusion license key** (if applicable)

---

## Getting Started

### 1) Clone & Install

```bash
git clone https://github.com/syncfusion/ej2-showcase-js-diagram-collaborative-editing.git
cd ej2-showcase-js-diagram-collaborative-editing
npm install
```

### 2) Configure Environment

`config/environment.js`

```js
export const environment = {
  production: false,
  signalRUrl: 'https://diagram-collaborative-editing-hxhkc9dsbeb2f2et.eastus2-01.azurewebsites.net/diagramhub',
  roomName: 'ej2_javascript_diagram',
};
```

### 3) Run the Development Server

```bash
npm start
```

The app will automatically open at → `http://localhost:8080`

---

## Usage

- Use the **Symbol Palette** to drop shapes on the canvas  
- Edit nodes and connectors using the **property panel**  
- Open two browser windows to see **real‑time collaboration** in action.
- Import/export diagrams using the toolbar  

---

## Collaboration: JavaScript Implementation

### CollabClient (SignalR Wrapper)

`collab/CollabClient.js`

```js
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

  registerHandlers(conn) {
    conn.on('OnConnectedAsync', async (connId) => {
      if (!connId) return;
      await this.connection.send('JoinDiagram', this.roomName, this.sessionId, null);
    });

    conn.on('ReceiveDataForEj2', (data) => this.eventBus.emit('receiveUpdates', data));
    conn.on('UserJoined', (message) => {
      this.eventBus.emit('toast', message);
    });
    conn.on('UserLeft', (message) => {
      this.eventBus.emit('toast', message);
    });
    conn.on('PeerSelectionChanged', (evt) => {
      this.eventBus.emit('renderPeerSelectionChanged', evt);
    });
  }
}
```

---

### AppShell (Composition Root)

`AppShell.js` - Initializes all components and wires event handlers:

```js
export class AppShell {
  constructor(root) {
    this.root = root;
    this.eventBus = new EventBus();
    this.selectionStore = new SelectionStore();
    this.toolbarStore = new ToolbarStore();

    this.collabClient = new CollabClient({
      environment,
      eventBus: this.eventBus,
      spinnerView: this.spinnerView,
    });

    this.diagramAdapter = new DiagramAdapter({
      container: root.querySelector('#diagram'),
      nodes: initialNodes,
      connectors: initialConnectors,
    });

    this.facade = new DiagramFacade({
      toolbarStore: this.toolbarStore,
      selectionStore: this.selectionStore,
      collabClient: this.collabClient,
    });
  }

  async init() {
    this.spinnerView.show();

    this.diagramAdapter.mount();
    this.facade.register(this.diagramAdapter);

    this.registerDiagramHandlers();
    this.registerCollabHandlers();

    await this.collabClient.connect();
    this.facade.fitToPage();
    this.facade.refreshToolbarState();
  }

  handleHistoryChange(args) {
    const changes = this.diagramAdapter.extractUpdates(args);
    if (changes.length > 0) {
      const { ids, bounds } = this.getSelectionBounds();
      const selectionPayload = { elementIds: ids, selectorBounds: bounds };
      this.collabClient.broadcastChanges(
        changes,
        this.collabClient.clientVersion,
        this.editedElements,
        selectionPayload,
        this.collabClient.roomName,
      );
    }
  }

  registerCollabHandlers() {
    this.eventBus.on('receiveUpdates', (data) => {
      this.patchPipeline.enqueueRemotePatch(data);
    });
    
    this.eventBus.on('renderPeerSelectionChanged', (selectionEvent) => {
      this.peerSelectionManager.peerSelectionChanged(selectionEvent);
    });
  }

  async destroy() {
    await this.collabClient.disconnect();
    this.diagramAdapter.destroy();
  }
}
```

---

## Server Hub (Minimal)

`DiagramHub.cs` - SignalR Hub on .NET backend:

```csharp
using Microsoft.AspNetCore.SignalR;

public class DiagramHub : Hub
{
    public override async Task OnConnectedAsync()
    {
        await Clients.Caller.SendAsync("OnConnectedAsync", Context.ConnectionId);
        await base.OnConnectedAsync();
    }

    public async Task BroadcastToOtherClients(
        string[] changes,
        int clientVersion,
        string[] editedElements,
        object selectionBounds,
        string roomName)
    {
        await Clients.Others.SendAsync("ReceiveDataForEj2", changes);
    }

    public async Task SelectElements(string[] elementIds, object bounds)
    {
        var evt = new {
            connectionId = Context.ConnectionId,
            userName = Context.User?.Identity?.Name ?? $"Guest-{Context.ConnectionId[..5]}",
            elementIds,
            selectorBounds = new { bounds }
        };

        await Clients.Others.SendAsync("PeerSelectionChanged", evt);
    }

    public async Task JoinDiagram(string roomName, string sessionId, string userId)
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, roomName);
        await Clients.Group(roomName).SendAsync("UserJoined", $"User {sessionId} joined");
    }

    public async Task ProvideDiagramState(string requestId, string data)
    {
        await Clients.Others.SendAsync("LoadDiagramData", new { requestId, data });
    }

    public async Task ClearSelectionForAll()
    {
        await Clients.Others.SendAsync("PeerSelectionCleared");
    }
}
```

---

## Events & Message Flow

### Outbound (Client → Server)

- **Diagram change detected** → `historyChange` event
- **Client computes deltas** using `diagramAdapter.extractUpdates()` → `diagram.getDiagramUpdates`
- **Broadcast**: `collabClient.broadcastChanges()` → `BroadcastToOtherClients`
- **Selection update**: `collabClient.selectElements()` → `SelectElements`

### Inbound (Server → Client)

- **Server broadcasts**: `ReceiveDataForEj2` → `receiveUpdates` and `ReceiveData` → `receiveData` events
- **Peer selection**: `PeerSelectionChanged` → `renderPeerSelectionChanged` event
- **Client applies deltas** using `diagramAdapter.applyUpdates()` → `diagram.setDiagramUpdates(data)`

---

## Contributing

We welcome contributions! Fork the repo, make your changes, and submit a pull request. Please follow contribution best practices.

---

## License

Syncfusion® libraries require a valid license key in production. See the Syncfusion licensing guide:  
<https://ej2.syncfusion.com/javascript/documentation/licensing/overview>

---

**Support & Feedback**

*   Open issues: <https://github.com/syncfusion/ej2-showcase-js-diagram-collaborative-editing/issues>
*   Explore Syncfusion® JavaScript controls: <https://www.syncfusion.com/javascript-ui-controls>
*   Community forums: <https://www.syncfusion.com/forums>
  
