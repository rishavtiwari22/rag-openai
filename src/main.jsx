import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Rag from './Rag.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Rag />
  </StrictMode>,
)
