import { DiagramFacade } from '../diagram/DiagramFacade';

export class PeerOverlayRenderer {
  constructor({ diagramContainer, collabClient }) {
    this.diagramContainer = diagramContainer;
    this.collabClient = collabClient;
    this.peerBadgeLayer = null;
  }

  render() {
    const diagramLayer = this.diagramContainer.querySelector('#diagram_diagramLayer');
    if (!diagramLayer) return;

    this.remove();

    const svgNS = 'http://www.w3.org/2000/svg';
    const badgeGroup = document.createElementNS(svgNS, 'g');
    badgeGroup.setAttribute('id', 'badge-layer');
    const renderedElementIds = new Set();

    this.collabClient.peerSelections.forEach((peerSelection) => {
      const selectorBounds = peerSelection.selectorBounds;
      if (!selectorBounds?.bounds) return;

      const boundsRect = selectorBounds.bounds;
      const centerX = boundsRect.x;
      const centerY = boundsRect.y;
      const width = (boundsRect.width || 0) + 2;
      const height = (boundsRect.height || 0) + 2;
      const rotationAngle = selectorBounds.rotationAngle || 0;
      const startX = centerX - (boundsRect.width || 0) / 2;
      const startY = centerY - (boundsRect.height || 0) / 2;
      const strokeColor = DiagramFacade.getUserColor(peerSelection.userName);

      const rect = document.createElementNS(svgNS, 'rect');
      rect.setAttribute('x', String(startX));
      rect.setAttribute('y', String(startY));
      rect.setAttribute('width', String(width));
      rect.setAttribute('height', String(height));
      rect.setAttribute('stroke', strokeColor);
      rect.setAttribute('stroke-width', '2');
      rect.setAttribute('fill', 'none');
      rect.setAttribute('transform', `rotate(${rotationAngle},${centerX},${centerY})`);
      badgeGroup.appendChild(rect);

      let overlapCount = 0;
      peerSelection.nodeIds?.forEach((id) => {
        if (renderedElementIds.has(id)) overlapCount += 1;
      });

      const radians = (rotationAngle * Math.PI) / 180;
      const originalBadgeX = centerX + width / 2;
      const originalBadgeY = centerY - height / 2;
      const finalBadgeX =
        centerX + (originalBadgeX - centerX) * Math.cos(radians) - (originalBadgeY - centerY) * Math.sin(radians) + 5;
      const finalBadgeY =
        centerY + (originalBadgeX - centerX) * Math.sin(radians) + (originalBadgeY - centerY) * Math.cos(radians) +
        20 * (overlapCount > 0 ? overlapCount : 0) -
        15;

      const peerUserName = String(peerSelection.userName || '');
      const peerUserId = parseInt(peerUserName, 10);
      if (!Number.isNaN(peerUserId)) {
        const badgeTitle = `G-${`0000${peerUserId}`.slice(-4)}`;
        const badgeLabel = `Guest ID: SF${`0000${peerUserId}`.slice(-4)}`;

        const foreignObject = document.createElementNS(svgNS, 'foreignObject');
        foreignObject.setAttribute('x', String(finalBadgeX));
        foreignObject.setAttribute('y', String(finalBadgeY));
        foreignObject.setAttribute('width', '50');
        foreignObject.setAttribute('height', '30');

        const badgeContainer = document.createElement('div');
        badgeContainer.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
        badgeContainer.setAttribute('title', badgeLabel);
        badgeContainer.setAttribute(
          'style',
          `background:${strokeColor};color:#fff;border-radius:10px;display:flex;align-items:center;justify-content:center;width:50px;height:30px;font-size:12px;`,
        );
        badgeContainer.textContent = badgeTitle;
        foreignObject.appendChild(badgeContainer);
        badgeGroup.appendChild(foreignObject);
      }

      peerSelection.nodeIds?.forEach((id) => renderedElementIds.add(id));
    });

    diagramLayer.appendChild(badgeGroup);
    this.peerBadgeLayer = badgeGroup;
  }

  remove() {
    this.peerBadgeLayer?.remove();
    this.peerBadgeLayer = null;
  }
}
