import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const publicFiles = Object.freeze([
  'index.html', 'styles.css', 'assets/mark.svg', 'js/app.js', 'js/scales.js', 'js/history.js',
]);
