import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import Login from './telas/Login'
import Obras from './telas/Obras'
import Obra from './telas/Obra'
import Orcamento from './telas/Orcamento'

function App() {
  const [sessao, setSessao] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [obraAberta, setObraAberta] = useState(null)
  const [orcamentoAberto, setOrcamentoAberto] = useState(null)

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
    setOrcamentoAberto(null)
    setObraAberta(null)
    await supabase.auth.signOut()
  }

  function voltarParaObras() {
    setOrcamentoAberto(null)
    setObraAberta(null)
  }

  if (carregando) return <p style={{ padding: 40 }}>Carregando...</p>
  if (!sessao) return <Login />

  let tela
  if (obraAberta === null) {
    tela = <Obras aoAbrir={setObraAberta} />
  } else if (orcamentoAberto === null) {
    tela = <Obra obra={obraAberta} aoVoltar={voltarParaObras} aoAbrirOrcamento={setOrcamentoAberto} />
  } else {
    tela = <Orcamento orcamento={orcamentoAberto} obra={obraAberta} aoVoltar={() => setOrcamentoAberto(null)} />
  }

  return (
    <div style={{ padding: 40, fontFamily: 'Arial' }}>
      <button onClick={sair}>Sair</button>
      {tela}
    </div>
  )
}

export default App