import { EventBus } from './core/EventBus';
import { environment } from './config/environment';
import { SelectionStore } from './state/SelectionStore';
import { ToolbarStore } from './state/ToolbarStore';
import { DiagramAdapter } from './diagram/DiagramAdapter';
import { DiagramFacade } from './diagram/DiagramFacade';
import { CollabClient } from './collab/CollabClient';
import { PatchPipeline } from './collab/PatchPipeline';
import { PeerSelectionManager } from './collab/PeerSelectionManager';
import { PeerOverlayRenderer } from './collab/PeerOverlayRenderer';
import { ToolbarView } from './ui/ToolbarView';
import { PropertyPanelsView } from './ui/PropertyPanelsView';
import { SymbolPaletteView } from './ui/SymbolPaletteView';
import { SpinnerView } from './ui/SpinnerView';
import { ToastView } from './ui/ToastView';
import { initialNodes, initialConnectors } from './data/initialDiagramData';
import diagramComponentLogo from './src/images/common_images/Diagram_Component.svg';

export class AppShell {
  constructor(root) {
    this.root = root;
    this.eventBus = new EventBus();
    this.selectionStore = new SelectionStore();
    this.toolbarStore = new ToolbarStore();

    this.spinnerView = new SpinnerView(document.querySelector('[data-role="spinner-overlay"]'));
    this.toastView = new ToastView(root.querySelector('[data-role="toast"]'));

    const footerLogo = root.querySelector('.footer-logo');
    if (footerLogo) footerLogo.src = diagramComponentLogo;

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

    this.patchPipeline = new PatchPipeline({
      diagramAdapter: this.diagramAdapter,
      eventBus: this.eventBus,
    });

    this.peerSelectionManager = new PeerSelectionManager({
      collabClient: this.collabClient,
      eventBus: this.eventBus,
      diagramAdapter: this.diagramAdapter,
    });

    this.peerOverlayRenderer = new PeerOverlayRenderer({
      diagramContainer: root.querySelector('#diagram-host'),
      collabClient: this.collabClient,
    });

    this.toolbarView = new ToolbarView({
      facade: this.facade,
      toolbarStore: this.toolbarStore,
      collabClient: this.collabClient,
    });

    this.propertyPanelsView = new PropertyPanelsView({
      container: root.querySelector('[data-role="property-panel"]'),
      selectionStore: this.selectionStore,
      facade: this.facade,
    });

    this.symbolPaletteView = new SymbolPaletteView({
      container: root.querySelector('#symbol-palette'),
    });

    this.editedElements = [];
    this.isGroupAction = false;
    this.pendingChanges = [];
    this.pendingEditedElements = [];
    this.historyBroadcastTimer = null;
    this.unsubscribers = [];
  }

  async init() {
    this.spinnerView.show();

    this.diagramAdapter.mount();
    this.facade.register(this.diagramAdapter);

    this.symbolPaletteView.init();
    this.toolbarView.init();
    this.propertyPanelsView.init();

    // Context-sensitive right panel: only reserve width when a panel is shown.
    let lastHasPanel = null;
    this.unsubscribers.push(
      this.selectionStore.subscribe((state) => {
        const hasPanel = state.type !== 'none';
        this.root.classList.toggle('has-panel', hasPanel);

        // When the right panel opens/closes, the diagram container width changes.
        // Update viewport via Syncfusion API.
        if (lastHasPanel !== hasPanel) {
          lastHasPanel = hasPanel;
          requestAnimationFrame(() => {
            try {
              this.facade.getDiagram()?.updateViewPort?.();
            } catch {
              // ignore
            }
          });
        }
      }),
    );

    this.registerDiagramHandlers();
    this.registerCollabHandlers();

    await this.collabClient.connect();
    this.facade.fitToPage();
    this.facade.refreshToolbarState();
  }

  registerDiagramHandlers() {
    this.diagramAdapter.onHistoryChange(this.handleHistoryChange.bind(this));
    this.diagramAdapter.onSelectionChange(this.handleSelectionChange.bind(this));
    this.diagramAdapter.onTextEdit(this.emitUpdatedSelection.bind(this));
    this.diagramAdapter.onPositionChange(this.emitUpdatedSelection.bind(this));
    this.diagramAdapter.onSizeChange(this.emitUpdatedSelection.bind(this));
    this.diagramAdapter.onRotateChange(this.emitUpdatedSelection.bind(this));
  }

  handleHistoryChange(args) {
    this.facade.refreshToolbarState();

    const changes = this.diagramAdapter.extractUpdates(args);
    const isUndo = args.action === 'Undo';
    const changeType = args.change?.type;
    const isStartGroup = changeType === (isUndo ? 'EndGroup' : 'StartGroup');
    const isEndGroup = changeType === (isUndo ? 'StartGroup' : 'EndGroup');

    if (isStartGroup) {
      this.editedElements = [];
      this.isGroupAction = true;
    }

    if (args.source?.length) {
      args.source.forEach((src) => {
        if (src?.id) this.editedElements.push(src.id);
      });
    }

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

    if (isEndGroup || !this.isGroupAction) {
      this.editedElements = [];
      this.isGroupAction = false;
    }
  }

  handleSelectionChange(args) {
    const values = Array.isArray(args.newValue) ? args.newValue : args.newValue ? [args.newValue] : [];

    if (values.length === 0) {
      this.selectionStore.clear();
      this.facade.refreshToolbarState();
      this.broadcastSelection([]);
      return;
    }

    if (values.length > 1) {
      const nodes = values.filter((item) => item?.offsetX !== undefined);
      const connectors = values.filter((item) => item?.sourceID !== undefined || item?.targetID !== undefined);
      this.selectionStore.update({
        type: 'multiple',
        selectedItem: { type: 'multiple', nodes, connectors },
        count: nodes.length + connectors.length,
      });
    } else {
      const item = values[0];
      if (item?.offsetX !== undefined) {
        this.selectionStore.update({ type: 'node', selectedItem: { type: 'node', node: item }, count: 1 });
      } else {
        this.selectionStore.update({
          type: 'connector',
          selectedItem: { type: 'connector', connector: item },
          count: 1,
        });
      }
    }

    this.facade.refreshToolbarState();
    if (args.state === 'Changed') {
      const ids = values.filter((value) => value?.id).map((value) => value.id);
      this.broadcastSelection(ids);
    }
  }

  registerCollabHandlers() {
    this.unsubscribers.push(
      this.eventBus.on('receiveData', ({ data }) => {
        this.patchPipeline.markLocalApply();
        this.patchPipeline.enqueueRemotePatch(data);
      }),
      this.eventBus.on('receiveUpdates', (data) => {
        if (this.patchPipeline.shouldSkipReceiveUpdates()) return;
        this.patchPipeline.enqueueRemotePatch(data);
      }),
      this.eventBus.on('loadDiagramData', (remoteData) => {
        if (remoteData?.data) this.diagramAdapter.diagram.loadDiagram(remoteData.data);
        this.facade.fitToPage();
      }),
      this.eventBus.on('saveDiagramStateRequested', (requestId) => {
        const data = this.diagramAdapter.diagram?.saveDiagram?.() || '';
        this.collabClient.provideDiagramState(requestId, data);
      }),
      this.eventBus.on('renderPeerSelectionChanged', (selectionEvent) => {
        this.peerSelectionManager.peerSelectionChanged(selectionEvent);
      }),
      this.eventBus.on('peerSelectionsChanged', () => {
        this.peerOverlayRenderer.render();
      }),
      this.eventBus.on('toast', (message) => this.toastView.show(message)),
      this.eventBus.on('userCount', (count) => {
        const guestEl = this.root.querySelector('[data-role="guest-count"]');
        if (guestEl) guestEl.textContent = String(count);
      }),
    );
  }

  broadcastSelection(selectedIds) {
    const selectedItems = this.diagramAdapter.diagram?.selectedItems;
    if (!selectedItems) return;

    const bounds = {
      bounds: {
        x: selectedItems.offsetX,
        y: selectedItems.offsetY,
        width: selectedItems.width,
        height: selectedItems.height,
      },
      rotationAngle: selectedItems.rotateAngle,
    };

    this.collabClient.selectElements(selectedIds, bounds);
  }

  getSelectionBounds(currentConnectionId) {
    const diagramInstance = this.diagramAdapter.diagram;
    const selectedItems = diagramInstance?.selectedItems;
    const currentlySelectedElementIds = new Set();
    let currentSelectionBounds = { bounds: null, rotationAngle: 0 };
    let shouldRefreshBadges = false;

    if (!selectedItems) return { ids: [], bounds: currentSelectionBounds };

    (selectedItems.nodes || []).forEach((node) => {
      const id = (node?.id || '').trim();
      if (id) currentlySelectedElementIds.add(id);
    });

    (selectedItems.connectors || []).forEach((connector) => {
      const id = (connector?.id || '').trim();
      if (id) currentlySelectedElementIds.add(id);
    });

    currentSelectionBounds = {
      bounds: {
        x: selectedItems.offsetX,
        y: selectedItems.offsetY,
        width: selectedItems.width,
        height: selectedItems.height,
      },
      rotationAngle: selectedItems.rotateAngle,
    };

    const peerConnectionIdsToRemove = [];

    this.collabClient.peerSelections.forEach((peerSelection, peerConnectionId) => {
      if (peerConnectionId === currentConnectionId) return;
      const peerSelectedNodeIds = peerSelection.nodeIds;

      if (currentlySelectedElementIds.size === 0) {
        const editedElementsSet = new Set(this.editedElements);
        const commonElementIds = Array.from(peerSelectedNodeIds).filter((elementId) => editedElementsSet.has(elementId));
        if (commonElementIds.length > 0) {
          for (const elementId of commonElementIds) {
            const diagramObject = diagramInstance?.getObject(elementId);
            if (!diagramObject) {
              peerSelectedNodeIds.delete(elementId);
              shouldRefreshBadges = true;
            }
          }
          if (peerSelectedNodeIds.size === 0) {
            peerConnectionIdsToRemove.push(peerConnectionId);
            shouldRefreshBadges = true;
          }
        }
      } else if (this.setsEqual(peerSelectedNodeIds, currentlySelectedElementIds)) {
        this.collabClient.peerSelections.set(peerConnectionId, { userName: peerSelection.userName, nodeIds: peerSelectedNodeIds, selectorBounds: currentSelectionBounds });
        shouldRefreshBadges = true;
      } else if (peerSelectedNodeIds && peerSelectedNodeIds.size > 0) {
        const firstElementId = Array.from(peerSelectedNodeIds)[0];
        let isConnector = false;

        if (selectedItems && selectedItems.nodes && selectedItems.nodes.length > 0 && firstElementId) {
          const currentNode = selectedItems.nodes[0];
          try {
            isConnector = (currentNode && currentNode.inEdges && currentNode.inEdges.indexOf(firstElementId) !== -1) ||
              (currentNode && currentNode.outEdges && currentNode.outEdges.indexOf(firstElementId) !== -1);
          } catch (e) {
            isConnector = false;
          }

          if (isConnector) {
            const connectorObj = diagramInstance?.getObject(firstElementId);
            if (connectorObj) {
              const sourcePoint = connectorObj.sourcePoint || (connectorObj.points && connectorObj.points[0]);
              const targetPoint = connectorObj.targetPoint || (connectorObj.points && connectorObj.points[connectorObj.points.length - 1]);
              if (sourcePoint && targetPoint) {
                const sourceX = sourcePoint.x || 0;
                const sourceY = sourcePoint.y || 0;
                const targetX = targetPoint.x || 0;
                const targetY = targetPoint.y || 0;
                const minX = Math.min(sourceX, targetX);
                const minY = Math.min(sourceY, targetY);
                const width = Math.abs(targetX - sourceX);
                const height = Math.abs(targetY - sourceY);
                const selectorBounds = {
                  bounds: {
                    x: minX + width / 2,
                    y: minY + height / 2,
                    width,
                    height,
                  },
                  rotationAngle: selectedItems.rotateAngle,
                };

                this.collabClient.peerSelections.set(peerConnectionId, { userName: peerSelection.userName, nodeIds: peerSelectedNodeIds, selectorBounds });
                shouldRefreshBadges = true;
              }
            }
          }

          if (peerSelectedNodeIds && peerSelectedNodeIds.size > 0) {
            let minLeft = Number.POSITIVE_INFINITY;
            let minTop = Number.POSITIVE_INFINITY;
            let maxRight = Number.NEGATIVE_INFINITY;
            let maxBottom = Number.NEGATIVE_INFINITY;

            Array.from(peerSelectedNodeIds).forEach((elementId) => {
              const obj = diagramInstance?.getObject(elementId);
              if (!obj) return;

              if (obj.offsetX !== undefined && obj.width !== undefined && obj.height !== undefined) {
                const nx = obj.offsetX ?? 0;
                const ny = obj.offsetY ?? 0;
                const w = obj.width ?? 0;
                const h = obj.height ?? 0;
                const left = nx - w / 2;
                const top = ny - h / 2;
                const right = nx + w / 2;
                const bottom = ny + h / 2;
                if (left < minLeft) minLeft = left;
                if (top < minTop) minTop = top;
                if (right > maxRight) maxRight = right;
                if (bottom > maxBottom) maxBottom = bottom;
              } else if (obj.sourcePoint && obj.targetPoint) {
                const pts = [obj.sourcePoint, obj.targetPoint];
                pts.forEach((pt) => {
                  const px = pt.x ?? 0;
                  const py = pt.y ?? 0;
                  if (px < minLeft) minLeft = px;
                  if (py < minTop) minTop = py;
                  if (px > maxRight) maxRight = px;
                  if (py > maxBottom) maxBottom = py;
                });
              }
            });

            const width = isFinite(maxRight - minLeft) ? (maxRight - minLeft) : 0;
            const height = isFinite(maxBottom - minTop) ? (maxBottom - minTop) : 0;
            const selectorBounds = {
              bounds: {
                x: minLeft + width / 2,
                y: minTop + height / 2,
                width,
                height,
              },
              rotationAngle: 0,
            };
            this.collabClient.peerSelections.set(peerConnectionId, { userName: peerSelection.userName, nodeIds: peerSelectedNodeIds, selectorBounds });
            shouldRefreshBadges = true;
          }
        }
      }
    });

    for (const connectionIdToRemove of peerConnectionIdsToRemove) {
      this.collabClient.peerSelections.delete(connectionIdToRemove);
    }
  
    if (shouldRefreshBadges) {
      this.eventBus.emit('peerSelectionsChanged');
    }

    return { ids: this.setToArray(currentlySelectedElementIds), bounds: currentSelectionBounds };
  }

  emitUpdatedSelection() {
    const selectedItems = this.diagramAdapter.diagram?.selectedItems;
    if (!selectedItems) return;
    const nodes = selectedItems.nodes || [];
    const connectors = selectedItems.connectors || [];
    const total = nodes.length + connectors.length;

    if (total === 0) return;

    if (total > 1) {
      this.selectionStore.update({
        type: 'multiple',
        selectedItem: { type: 'multiple', nodes, connectors },
        count: total,
      });
    } else if (nodes.length === 1) {
      this.selectionStore.update({ type: 'node', selectedItem: { type: 'node', node: nodes[0] }, count: 1 });
    } else {
      this.selectionStore.update({
        type: 'connector',
        selectedItem: { type: 'connector', connector: connectors[0] },
        count: 1,
      });
    }
  }

  // --- Helpers --------------------------------------------------------
  setToArray(elementIdSet) {
    const elementIdArray = [];
    elementIdSet.forEach(elementId => elementIdArray.push(elementId));
    return elementIdArray;
  }

  setsEqual(setA, setB) {
    if (setA.size !== setB.size) return false;
    let isEqual = true;
    setA.forEach(elementId => {
      if (!setB.has(elementId)) isEqual = false;
    });
    return isEqual;
  }

  boundsEqual(boundsA, boundsB) {
    if (!boundsA && !boundsB) return true;
    if (!boundsA || !boundsB) return false;
    return boundsA.x === boundsB.x &&
      boundsA.y === boundsB.y &&
      boundsA.width === boundsB.width &&
      boundsA.height === boundsB.height;
  }

  async destroy() {
    if (this.historyBroadcastTimer) {
      clearTimeout(this.historyBroadcastTimer);
      this.historyBroadcastTimer = null;
    }
    this.unsubscribers.forEach((unsubscribe) => unsubscribe?.());
    this.peerOverlayRenderer.remove();
    this.symbolPaletteView.destroy();
    this.toolbarView.destroy();
    this.propertyPanelsView.destroy();
    this.facade.unregister();
    await this.collabClient.disconnect();
    this.diagramAdapter.destroy();
  }
}
