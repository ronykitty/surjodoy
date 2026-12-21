import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __SURJODOY_APP_READY__?: boolean;
  }
}

window.__SURJODOY_APP_READY__ = true;
createRoot(document.getElementById('root')!).render(<App />);
