import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import Login from './telas/Login'

function Inicio() {
  const [obras, setObras] = useState([])

  useEffect(() => {
    supabase.from('obras').select('id, nome').order('nome')
      .then(({ data }) => setObras(data || []))
  }, [])

  return (
    <div style={{ padding: 40, fontFamily: 'Arial' }}>
      <button onClick={() => supabase.auth.signOut()}>Sair</button>
      <h1>Minhas obras</h1>
      {obras.length === 0 ? <p>Nenhuma obra cadastrada</p> : (
        <ul>{obras.map((obra) => <li key={obra.id}>{obra.nome}</li>)}</ul>
      )}
    </div>
  )
}

function App() {
  const [sessao, setSessao] = useState(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSessao(data.session)
      setCarregando(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_evento, novaSessao) => {
      setSessao(novaSessao)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (carregando) return <p style={{ padding: 40 }}>Carregando...</p>
  if (!sessao) return <Login />
  return <Inicio />
}

export default App