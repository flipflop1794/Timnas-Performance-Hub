// V1.64 the scanner that reads screenshots on the device (its React screens and the reading code). Loaded when a coach
// opens it (src/hub/lazy.js); nothing else in the hub imports these files.
export { default as LocalResultScanner, BatchLocalResultScanner } from '../components/LocalResultScanner.jsx';
export { normalizeScannerHeroKey, scanReplayDraft } from '../lib/localResultScanner.js';
export { SCANNER, scannerRules } from './i18n_scanner.js';
export { createRoot } from 'react-dom/client';
export { createElement } from 'react';
export { default as scannerCss } from './scrim_log_scanner.css';
