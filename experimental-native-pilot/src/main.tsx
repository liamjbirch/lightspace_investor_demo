import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

console.log('🚀 MAIN.TSX LOADING - START');

createRoot(document.getElementById('root')!).render(
  <App />,
)

console.log('🚀 MAIN.TSX LOADING - END');
