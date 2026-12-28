import React from 'react';
import { createRoot } from 'react-dom/client';
import DemoApp from './DemoApp';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Demo root element was not found.');

document.documentElement.dataset.theme = 'light';
document.documentElement.lang = 'en';
createRoot(rootElement).render(<React.StrictMode><DemoApp /></React.StrictMode>);
