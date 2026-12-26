import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import { createServerApi, watchForChanges } from './server-api'
import './styles.css'

window.api = createServerApi()
watchForChanges()

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
