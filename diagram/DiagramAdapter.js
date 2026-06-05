import {
  BpmnDiagrams,
  ConnectorBridging,
  Diagram,
  UndoRedo,
  DiagramCollaboration,
  DiagramConstraints,
  DiagramTools,
  PrintAndExport,
} from '@syncfusion/ej2-diagrams';
Diagram.Inject(UndoRedo, PrintAndExport, BpmnDiagrams, ConnectorBridging, DiagramCollaboration)

const GRID_INTERVAL = [1, 9, 0.25, 9.75, 0.25, 9.75, 0.25, 9.75, 0.25, 9.75, 0.25, 9.75, 0.25, 9.75, 0.25, 9.75, 0.25, 9.75, 0.25, 9.75];

export class DiagramAdapter {
  constructor({ container, nodes = [], connectors = [] }) {
    this.container = container;
    this.diagram = null;
    this.callbacks = {
      onHistoryChange: null,
      onSelectionChange: null,
      onTextEdit: null,
      onPositionChange: null,
      onSizeChange: null,
      onRotateChange: null,
    };
    this.nodes = nodes;
    this.connectors = connectors;
  }

  mount() {
    this.diagram = new Diagram({
      width: '100%',
      height: '100%',
      nodes: this.nodes,
      connectors: this.connectors,
      constraints: DiagramConstraints.Default | DiagramConstraints.UndoRedo,
      enableCollaborativeEditing: true,
      snapSettings: {
        horizontalGridlines: { lineColor: 'lightgray', lineIntervals: GRID_INTERVAL, snapIntervals: [20] },
        verticalGridlines: { lineColor: 'lightgray', lineIntervals: GRID_INTERVAL, snapIntervals: [20] },
      },
      scrollSettings: { scrollLimit: 'Infinity' },
      tool: DiagramTools.Default,
      getNodeDefaults: (node) => this.getNodeDefaults(node),
      getConnectorDefaults: (connector) => this.getConnectorDefaults(connector),
      historyChange: (args) => this.callbacks.onHistoryChange?.(args),
      selectionChange: (args) => this.callbacks.onSelectionChange?.(args),
      textEdit: (args) => this.callbacks.onTextEdit?.(args),
      positionChange: (args) => this.callbacks.onPositionChange?.(args),
      sizeChange: (args) => this.callbacks.onSizeChange?.(args),
      rotateChange: (args) => this.callbacks.onRotateChange?.(args),
    });

    this.diagram.appendTo(this.container);
    return this.diagram;
  }

  destroy() {
    if (!this.diagram) return;
    this.diagram.destroy();
    this.diagram = null;
  }

  onHistoryChange(handler) {
    this.callbacks.onHistoryChange = handler;
  }

  onSelectionChange(handler) {
    this.callbacks.onSelectionChange = handler;
  }

  onTextEdit(handler) {
    this.callbacks.onTextEdit = handler;
  }

  onPositionChange(handler) {
    this.callbacks.onPositionChange = handler;
  }

  onSizeChange(handler) {
    this.callbacks.onSizeChange = handler;
  }

  onRotateChange(handler) {
    this.callbacks.onRotateChange = handler;
  }

  applyUpdates(data) {
    if (!this.diagram || !data) return;
    this.diagram.setDiagramUpdates(data);
  }

  extractUpdates(args) {
    if (!this.diagram) return [];
    return this.diagram.getDiagramUpdates(args) || [];
  }

  getObject(id) {
    return this.diagram?.getObject(id);
  }

  getNodeDefaults(node) {
    if (node.id === 'TitleNode') {
      node.style = { fill: 'transparent', strokeColor: 'transparent', strokeWidth: 0 };
    }else if (node.style?.fill === 'white' && node.style.strokeColor === 'black') {
      node.style = { fill: '#FFFFFF', strokeColor: '#000000ff' };
    }
    return node;
  }

  getConnectorDefaults(connector) {
    connector.style = { strokeColor: '#424242', strokeWidth: 2 };
    connector.targetDecorator = {
      shape: 'Arrow',
      style: { fill: '#000000ff', strokeColor: '#0f0f0fff' },
    };
    return connector;
  }
}
