import {
  DiagramTools,
  ConnectorConstraints,
  NodeConstraints,
} from '@syncfusion/ej2-diagrams';

export class DiagramFacade {
  constructor({ toolbarStore, selectionStore, collabClient }) {
    this.toolbarStore = toolbarStore;
    this.selectionStore = selectionStore;
    this.collabClient = collabClient;
    this.adapter = null;
    this.maxLoadSizeBytes = 5 * 1024 * 1024;
  }

  register(adapter) {
    this.adapter = adapter;
  }

  unregister() {
    this.adapter = null;
  }

  getDiagram() {
    return this.adapter?.diagram || null;
  }

  undo() {
    this.adapter?.diagram?.undo();
    this.refreshToolbarState();
  }

  redo() {
    this.adapter?.diagram?.redo();
    this.refreshToolbarState();
  }

  canUndo() {
    return this.adapter?.diagram?.historyManager?.canUndo ?? false;
  }

  canRedo() {
    return this.adapter?.diagram?.historyManager?.canRedo ?? false;
  }

  cut() {
    this.adapter?.diagram?.cut();
  }

  copy() {
    this.adapter?.diagram?.copy();
  }

  paste() {
    this.adapter?.diagram?.paste();
  }

  group() {
    this.adapter?.diagram?.group();
    this.refreshToolbarState();
  }

  ungroup() {
    this.adapter?.diagram?.unGroup?.();
    this.refreshToolbarState();
  }

  setDrawingTool(tool) {
    const diagram = this.adapter?.diagram;
    if (!diagram) return;

    if (tool === 'Default') {
      diagram.tool = DiagramTools.Default;
    } else if (tool === 'Text') {
      diagram.tool = DiagramTools.DrawOnce;
      diagram.drawingObject = { shape: { type: 'Text' } };
    } else if (tool === 'Pan') {
      diagram.tool = DiagramTools.ZoomPan;
    }
  }

  drawShape(shape) {
    const diagram = this.adapter?.diagram;
    if (!diagram) return;
    diagram.tool = DiagramTools.ContinuousDraw;
    diagram.drawingObject = { shape: { type: 'Basic', shape } };
  }

  drawConnector(type) {
    const diagram = this.adapter?.diagram;
    if (!diagram) return;
    diagram.tool = DiagramTools.ContinuousDraw;
    diagram.drawingObject = { id: `connector_${Date.now()}`, type };
  }

  zoomIn() {
    this.adapter?.diagram?.zoomTo({ type: 'ZoomIn', zoomFactor: 0.2 });
  }

  zoomOut() {
    this.adapter?.diagram?.zoomTo({ type: 'ZoomOut', zoomFactor: 0.2 });
  }

  fitToPage() {
    this.adapter?.diagram?.fitToPage({ mode: 'Page', region: 'Content', canZoomOut: true });
  }

  clearDiagram() {
    const diagram = this.adapter?.diagram;
    if (!diagram) return;

    diagram.startGroupAction();
    for (let i = diagram.nodes.length - 1; i >= 0; i -= 1) diagram.remove(diagram.nodes[i]);
    for (let i = diagram.connectors.length - 1; i >= 0; i -= 1) diagram.remove(diagram.connectors[i]);
    diagram.endGroupAction();
    diagram.clearHistory();

    this.selectionStore.clear();
    this.toolbarStore.reset();
  }

  async loadDiagram(data) {
    const diagram = this.adapter?.diagram;
    if (!diagram || typeof data !== 'string') return false;
    if (data.length > this.maxLoadSizeBytes) return false;
    diagram.loadDiagram(data);
    this.refreshToolbarState();
    await this.collabClient.broadcastLoadDiagram(data);
    diagram.updateViewPort?.();
    return true;
  }

  saveDiagram() {
    const diagram = this.adapter?.diagram;
    if (!diagram) return '{}';

    const json = diagram.saveDiagram();
    const blob = new Blob([json], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'flowchart.json';
    link.click();
    URL.revokeObjectURL(link.href);
    return json;
  }

  exportDiagram(format) {
    this.adapter?.diagram?.exportDiagram({
      format,
      mode: 'Download',
      region: 'Content',
      fileName: 'Diagram',
    });
  }

  print() {
    this.adapter?.diagram?.print({ region: 'Content' });
  }

  updateNodeProperties(properties) {
    const selectedNodes = this.adapter?.diagram?.selectedItems?.nodes || [];
    selectedNodes.forEach((node) => {
      if (properties.offsetX !== undefined) node.offsetX = properties.offsetX;
      if (properties.offsetY !== undefined) node.offsetY = properties.offsetY;
      if (properties.width !== undefined) node.width = properties.width;
      if (properties.height !== undefined) node.height = properties.height;
      if (properties.rotateAngle !== undefined) node.rotateAngle = properties.rotateAngle;
      if (properties.aspectRatio !== undefined) {
        const current = node.constraints ?? NodeConstraints.Default;
        node.constraints = properties.aspectRatio
          ? current | NodeConstraints.AspectRatio
          : current & ~NodeConstraints.AspectRatio;
      }

      if (
        properties.fillColor !== undefined ||
        properties.strokeColor !== undefined ||
        properties.strokeWidth !== undefined ||
        properties.opacity !== undefined ||
        properties.borderDashArray !== undefined
      ) {
        const style = node.style || {};
        node.style = {
          ...style,
          fill: properties.fillColor ?? style.fill,
          strokeColor: properties.strokeColor ?? style.strokeColor,
          strokeWidth: properties.strokeWidth ?? style.strokeWidth,
          opacity: properties.opacity ?? style.opacity,
          strokeDashArray: properties.borderDashArray ?? style.strokeDashArray,
        };
      }

      const ann = node.annotations?.[0];
      if (ann) {
        ann.style = ann.style || {};
        if (properties.text !== undefined) ann.content = properties.text;
        if (properties.fontSize !== undefined) ann.style.fontSize = properties.fontSize;
        if (properties.fontFamily !== undefined) ann.style.fontFamily = properties.fontFamily;
        if (properties.fontColor !== undefined) ann.style.color = properties.fontColor;
        if (properties.bold !== undefined) ann.style.bold = properties.bold;
        if (properties.italic !== undefined) ann.style.italic = properties.italic;
        if (properties.underline !== undefined) ann.style.textDecoration = properties.underline ? 'Underline' : 'None';
        if (properties.textOpacity !== undefined) ann.style.opacity = properties.textOpacity;
        if (properties.textAlign !== undefined) ann.style.textAlign = properties.textAlign;
        if (properties.textPosition !== undefined) ann.offset = DiagramFacade.getOffset(properties.textPosition);
      }
    });
    this.adapter?.diagram?.dataBind?.();
  }

  updateNodeGradient(data) {
    const selectedNodes = this.adapter?.diagram?.selectedItems?.nodes || [];
    selectedNodes.forEach((node) => {
      const style = node.style || {};
      if (!data) {
        node.style = {
          ...style,
          fill: style.fill || '#6BA5D7',
          gradient: { type: 'None', x1: 0, y1: 0, x2: 0, y2: 0, stops: [] },
        };
      } else {
        const coords = DiagramFacade.gradientCoords(data.direction);
        node.style = {
          ...style,
          gradient: {
            type: 'Linear',
            x1: coords.x1,
            y1: coords.y1,
            x2: coords.x2,
            y2: coords.y2,
            stops: [
              { color: data.color1, offset: 0 },
              { color: data.color2, offset: 100 },
            ],
          },
        };
      }
    });
    this.adapter?.diagram?.dataBind?.();
  }

  updateNodeHyperlink(data) {
    const node = this.adapter?.diagram?.selectedItems?.nodes?.[0];
    const diagram = this.adapter?.diagram;
    if (!diagram || !node) return;

    const normalized = data
      ? {
        link: data.link || '',
        content: data.content || '',
        hyperlinkOpenState: data.hyperlinkOpenState || 'NewTab',
      }
      : null;

    if (!normalized || !normalized.link) {
      if (node.annotations?.[0]) node.annotations[0].hyperlink = undefined;
      diagram.dataBind?.();
      return;
    }

    if (!node.annotations || node.annotations.length === 0) {
      diagram.addLabels(node, [{ content: normalized.content || '', hyperlink: normalized }]);
    } else {
      const ann = node.annotations[0];
      ann.hyperlink = normalized;
      if (normalized.content) ann.content = normalized.content;
    }
    diagram.dataBind?.();
  }

  updateConnectorProperties(properties) {
    const connectors = this.adapter?.diagram?.selectedItems?.connectors || [];
    connectors.forEach((connector) => {
      if (properties.connectorType !== undefined) connector.type = properties.connectorType;

      if (
        properties.strokeColor !== undefined ||
        properties.strokeWidth !== undefined ||
        properties.strokeDashArray !== undefined ||
        properties.opacity !== undefined
      ) {
        connector.style = {
          ...connector.style,
          strokeColor: properties.strokeColor ?? connector.style?.strokeColor,
          strokeWidth: properties.strokeWidth ?? connector.style?.strokeWidth,
          strokeDashArray: properties.strokeDashArray ?? connector.style?.strokeDashArray,
          opacity: properties.opacity ?? connector.style?.opacity,
        };
      }

      if (properties.sourceDecorator !== undefined || properties.startArrowSize !== undefined) {
        connector.sourceDecorator = {
          ...connector.sourceDecorator,
          shape: properties.sourceDecorator ?? connector.sourceDecorator?.shape,
          width: properties.startArrowSize ?? connector.sourceDecorator?.width,
          height: properties.startArrowSize ?? connector.sourceDecorator?.height,
        };
      }

      if (properties.targetDecorator !== undefined || properties.endArrowSize !== undefined) {
        connector.targetDecorator = {
          ...connector.targetDecorator,
          shape: properties.targetDecorator ?? connector.targetDecorator?.shape,
          width: properties.endArrowSize ?? connector.targetDecorator?.width,
          height: properties.endArrowSize ?? connector.targetDecorator?.height,
        };
      }

      if (properties.bridging !== undefined) {
        const current = connector.constraints ?? ConnectorConstraints.Default;
        connector.constraints = properties.bridging
          ? current | ConnectorConstraints.Bridging
          : current & ~ConnectorConstraints.Bridging;
      }

      const ann = connector.annotations?.[0];
      if (ann) {
        ann.style = ann.style || {};
        if (properties.text !== undefined) ann.content = properties.text;
        if (properties.fontSize !== undefined) ann.style.fontSize = properties.fontSize;
        if (properties.fontFamily !== undefined) ann.style.fontFamily = properties.fontFamily;
        if (properties.fontColor !== undefined) ann.style.color = properties.fontColor;
        if (properties.bold !== undefined) ann.style.bold = properties.bold;
        if (properties.italic !== undefined) ann.style.italic = properties.italic;
        if (properties.underline !== undefined) ann.style.textDecoration = properties.underline ? 'Underline' : 'None';
        if (properties.textOpacity !== undefined) ann.style.opacity = properties.textOpacity;
        if (properties.textAlign !== undefined) ann.style.textAlign = properties.textAlign;
        if (properties.textPosition !== undefined) ann.alignment = properties.textPosition;
      }
    });
    this.adapter?.diagram?.dataBind?.();
  }

  getSelectionCount() {
    const selectedItems = this.adapter?.diagram?.selectedItems;
    if (!selectedItems) return 0;
    return (selectedItems.nodes?.length || 0) + (selectedItems.connectors?.length || 0);
  }

  isGroupNodeSelected() {
    const selectedItems = this.adapter?.diagram?.selectedItems;
    if (!selectedItems) return false;
    const nodes = selectedItems.nodes || [];
    const connectors = selectedItems.connectors || [];
    return nodes.length === 1 && connectors.length === 0 && Array.isArray(nodes[0].children) && nodes[0].children.length > 0;
  }

  refreshToolbarState() {
    const count = this.getSelectionCount();
    this.toolbarStore.update({
      isUndoEnabled: this.canUndo(),
      isRedoEnabled: this.canRedo(),
      isCutEnabled: count > 0,
      isCopyEnabled: count > 0,
      isGroupEnabled: count >= 2,
      isUngroupEnabled: this.isGroupNodeSelected(),
    });
  }

  static getOffset(position) {
    switch ((position || '').toLowerCase()) {
      case 'topleft':
        return { x: 0, y: 0 };
      case 'topcenter':
        return { x: 0.5, y: 0 };
      case 'topright':
        return { x: 1, y: 0 };
      case 'middleleft':
        return { x: 0, y: 0.5 };
      case 'middleright':
        return { x: 1, y: 0.5 };
      case 'bottomleft':
        return { x: 0, y: 1 };
      case 'bottomcenter':
        return { x: 0.5, y: 1 };
      case 'bottomright':
        return { x: 1, y: 1 };
      default:
        return { x: 0.5, y: 0.5 };
    }
  }

  static gradientCoords(direction) {
    switch (direction) {
      case 'LeftToRight':
        return { x1: 0, y1: 0, x2: 100, y2: 0 };
      case 'RightToLeft':
        return { x1: 100, y1: 0, x2: 0, y2: 0 };
      case 'BottomToTop':
        return { x1: 0, y1: 100, x2: 0, y2: 0 };
      default:
        return { x1: 0, y1: 0, x2: 0, y2: 100 };
    }
  }

  static getUserColor(userName) {
    const colors = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#6366f1', '#14b8a6'];
    if (userName && !Number.isNaN(Number(userName))) return colors[Math.abs(Number(userName)) % colors.length];
    if (userName) return colors[Math.abs(DiagramFacade.simpleHash(userName)) % colors.length];
    return colors[0];
  }

  static simpleHash(value) {
    let hash = 0;
    for (let i = 0; i < value.length; i += 1) hash += value.charCodeAt(i);
    return hash;
  }
}
