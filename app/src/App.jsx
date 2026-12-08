import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import Login from './telas/Login'
import Obras from './telas/Obras'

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

  return (
    <div style={{ padding: 40, fontFamily: 'Arial', textAlign: 'left' }}>
      <button onClick={() => supabase.auth.signOut()}>Sair</button>
      <Obras />
    </div>
  )
}

export default App