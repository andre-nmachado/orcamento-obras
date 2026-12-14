import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import Login from './telas/Login'
import Obras from './telas/Obras'
import Obra from './telas/Obra'

function App() {
  const [sessao, setSessao] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [obraAberta, setObraAberta] = useState(null)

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

  async function sair() {
    setObraAberta(null)
    await supabase.auth.signOut()
  }

  if (carregando) return <p style={{ padding: 40 }}>Carregando...</p>
  if (!sessao) return <Login />

  return (
    <div style={{ padding: 40, fontFamily: 'Arial' }}>
      <button onClick={sair}>Sair</button>
      {obraAberta === null
        ? <Obras aoAbrir={setObraAberta} />
        : <Obra obra={obraAberta} aoVoltar={() => setObraAberta(null)} />}
    </div>
  )
}

export default App