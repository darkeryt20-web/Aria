import JSZip from 'jszip';
import { saveAs } from 'file-saver';

import manifestJsonRaw from '../../aria-cookie-extension/manifest.json?raw';
import backgroundJsRaw from '../../aria-cookie-extension/background.js?raw';
import popupHtmlRaw from '../../aria-cookie-extension/popup.html?raw';
import popupCssRaw from '../../aria-cookie-extension/popup.css?raw';
import popupJsRaw from '../../aria-cookie-extension/popup.js?raw';
import readmeMdRaw from '../../aria-cookie-extension/README.md?raw';

export async function downloadAriaExtensionZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('aria-cookie-extension');
  if (!root) {
    throw new Error('Failed to initialize aria-cookie-extension archive folder.');
  }

  root.file('manifest.json', manifestJsonRaw);
  root.file('background.js', backgroundJsRaw);
  root.file('popup.html', popupHtmlRaw);
  root.file('popup.css', popupCssRaw);
  root.file('popup.js', popupJsRaw);
  root.file('README.md', readmeMdRaw);

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  saveAs(blob, 'aria-cookie-extension.zip');
}
