import { watchUpdates } from './updates';
import { createRoot } from 'react-dom/client';
import App from './App';
import './style.css';
import './journey.css';
import './simple.css';
import './brain.css';
import './scan.css';
import './clarity.css';
import './puzzle.css';

createRoot(document.getElementById('root')!).render(<App/>);

if (import.meta.env.PROD) watchUpdates();
