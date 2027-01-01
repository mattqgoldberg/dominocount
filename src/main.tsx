import { createRoot } from 'react-dom/client'
import { Scorecard } from './Scorecard'
import '@fontsource-variable/dm-sans/index.css'
import './style.css'
import './scorecard.css'

createRoot(document.getElementById('root')!).render(<Scorecard />)
