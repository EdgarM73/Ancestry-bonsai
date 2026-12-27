import React from 'react'
import ReactDOM from 'react-dom/client'
import { errorMessage } from '../../shared/error-message'
import { App } from './App'
import { createServerApi, getSession, watchForChanges } from './server-api'
import './styles.css'

window.api = createServerApi()
watchForChanges()

const root = ReactDOM.createRoot(document.getElementById('root')!)
// Die Rolle steht vor dem ersten Laden fest, denn nicht jede darf alles abfragen.
getSession().then((session) => {
  root.render(<React.StrictMode><App session={session} /></React.StrictMode>)
}, (error) => {
  root.render(
    <main>
      <h1>Ancestry Bonsai</h1>
      <p role="alert" className="field-error">{errorMessage(error)}</p>
    </main>
  )
})
