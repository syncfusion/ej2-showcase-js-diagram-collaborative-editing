export class PeerSelectionManager {
  constructor({ collabClient, eventBus, diagramAdapter }) {
    this.collabClient = collabClient;
    this.eventBus = eventBus;
    this.diagramAdapter = diagramAdapter;
  }

   peerSelectionChanged(selectionEvent) {
    const diagram = this.diagramAdapter?.diagram;
    if (!diagram || !selectionEvent || !selectionEvent.userId || !(selectionEvent.elementIds && selectionEvent.elementIds.length)) {
      if (selectionEvent?.connectionId) this.collabClient.peerSelections.delete(selectionEvent.connectionId);
    } else {
      const peerConnectionId = selectionEvent.connectionId ?? '';
      const peerSelectedNodeIds = new Set((selectionEvent.elementIds || []));
      const peerSelectorBounds = selectionEvent.selectorBounds || null;

      this.collabClient.peerSelections.set(peerConnectionId, {
        userName: selectionEvent.userName || '',
        nodeIds: peerSelectedNodeIds,
        selectorBounds: peerSelectorBounds
      });

      this.collabClient.peerSelections.forEach((existingPeerSelection, existingPeerConnectionId) => {
        if (existingPeerConnectionId === peerConnectionId) return;
        if (existingPeerSelection.nodeIds && this.setsEqual(existingPeerSelection.nodeIds, peerSelectedNodeIds)) {
          const existingPeerBounds = existingPeerSelection.selectorBounds || null;
          const newPeerBounds = peerSelectorBounds;
          if (!this.boundsEqual(existingPeerBounds?.bounds, newPeerBounds?.bounds) ||
            (existingPeerBounds?.rotationAngle || 0) !== (newPeerBounds?.rotationAngle || 0)) {
            this.collabClient.peerSelections.set(existingPeerConnectionId, {
              userName: existingPeerSelection.userName,
              nodeIds: existingPeerSelection.nodeIds,
              selectorBounds: peerSelectorBounds
            });
          }
        }
      });

      // If the incoming selection's node IDs appear inside any existing peer selection,
      // recompute that peer's selector bounds from the actual diagram objects and update it.
      this.collabClient.peerSelections.forEach((existingPeerSelection, existingPeerConnectionId) => {
        if (existingPeerConnectionId === peerConnectionId) { return; }
        if (!existingPeerSelection.nodeIds || existingPeerSelection.nodeIds.size === 0) { return; }
        const diagram = this.diagramAdapter?.diagram;

        const hasOverlap = Array.from(existingPeerSelection.nodeIds).some((id) => {
          const obj = diagram.getObject?.(id);
          if (!obj) { return false; }

          // If object is a connector, treat as overlap
          if (obj.sourcePoint && obj.targetPoint) {
            return true;
          }

          // Default: check normal node id overlap
          return peerSelectedNodeIds.has(id);
        });

        // If any of the newly selected ids are contained in this peer's node set
        //const hasOverlap = Array.from(existingPeerSelection.nodeIds).some((id) => peerSelectedNodeIds.has(id));
        if (!hasOverlap) { return; }

        if (!diagram) { return; }

        let minLeft = Number.POSITIVE_INFINITY;
        let minTop = Number.POSITIVE_INFINITY;
        let maxRight = Number.NEGATIVE_INFINITY;
        let maxBottom = Number.NEGATIVE_INFINITY;

        Array.from(existingPeerSelection.nodeIds).forEach((elementId) => {
          const obj = diagram?.getObject?.(elementId);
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

        if (minLeft === Number.POSITIVE_INFINITY || maxRight === Number.NEGATIVE_INFINITY) {
          // nothing found for this peer selection
          return;
        }

        const width = isFinite(maxRight - minLeft) ? (maxRight - minLeft) : 0;
        const height = isFinite(maxBottom - minTop) ? (maxBottom - minTop) : 0;
        const rotationAngle = existingPeerSelection.selectorBounds?.rotationAngle || 0;
        const computedBounds = {
          bounds: {
            x: minLeft + width / 2,
            y: minTop + height / 2,
            width,
            height
          },
          rotationAngle
        };

        this.collabClient.peerSelections.set(existingPeerConnectionId, { userName: existingPeerSelection.userName, nodeIds: existingPeerSelection.nodeIds, selectorBounds: computedBounds });
      });
    }
    this.eventBus.emit('peerSelectionsChanged');
  }

  setsEqual(a, b) {
    if (a.size !== b.size) return false;
    for (const item of a.values()) {
      if (!b.has(item)) return false;
    }
    return true;
  }

  boundsEqual(a, b) {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
  }
}
