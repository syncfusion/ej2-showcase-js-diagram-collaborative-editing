import '@syncfusion/ej2-base/styles/tailwind3.css';
import '@syncfusion/ej2-buttons/styles/tailwind3.css';
import '@syncfusion/ej2-inputs/styles/tailwind3.css';
import '@syncfusion/ej2-popups/styles/tailwind3.css';
import '@syncfusion/ej2-lists/styles/tailwind3.css';
import "@syncfusion/ej2-dropdowns/styles/tailwind3.css";
import '@syncfusion/ej2-splitbuttons/styles/tailwind3.css';
import '@syncfusion/ej2-navigations/styles/tailwind3.css';
import '@syncfusion/ej2-diagrams/styles/tailwind3.css';
import "@syncfusion/ej2-notifications/styles/tailwind3.css";

import './styles/main.css';
import { AppShell } from '../AppShell';

let appShell = null;

async function init() {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  appShell = new AppShell(appRoot);
  await appShell.init();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    init();
  });
} else {
  init();
}

window.addEventListener('beforeunload', async () => {
  if (appShell) {
    await appShell.destroy();
  }
});

