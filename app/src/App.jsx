import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import Login from './telas/Login'
import Obras from './telas/Obras'
import Obra from './telas/Obra'
import Orcamento from './telas/Orcamento'
import Composicoes from './telas/Composicoes'
import Composicao from './telas/Composicao'

function App() {
  const [sessao, setSessao] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [obraAberta, setObraAberta] = useState(null)
  const [orcamentoAberto, setOrcamentoAberto] = useState(null)
  // T44: área aberta. Ao voltar das composições, a obra ou o orçamento continua aberto.
  const [area, setArea] = useState('obras') // 'obras' ou 'composicoes'
  const [composicaoAbertaId, setComposicaoAbertaId] = useState(null)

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
    setArea('obras')
    setComposicaoAbertaId(null)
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
  if (area === 'composicoes' && composicaoAbertaId === null) {
    tela = <Composicoes aoAbrir={setComposicaoAbertaId} />
  } else if (area === 'composicoes') {
    tela = <Composicao composicaoId={composicaoAbertaId} aoVoltar={() => setComposicaoAbertaId(null)} />
  } else if (obraAberta === null) {
    tela = <Obras aoAbrir={setObraAberta} />
  } else if (orcamentoAberto === null) {
    tela = <Obra obra={obraAberta} aoVoltar={voltarParaObras} aoAbrirOrcamento={setOrcamentoAberto} />
  } else {
    tela = <Orcamento orcamento={orcamentoAberto} obra={obraAberta} aoVoltar={() => setOrcamentoAberto(null)} />
  }

  let textoObras = 'Minhas obras'
  if (area === 'composicoes' && orcamentoAberto) textoObras = '← Voltar ao orçamento'
  else if (area === 'composicoes' && obraAberta) textoObras = '← Voltar à obra'

  return (
    <div style={{ padding: 40, fontFamily: 'Arial' }}>
      <button onClick={sair}>Sair</button>{' '}
      {area === 'composicoes'
        ? <button onClick={() => setArea('obras')}>{textoObras}</button>
        : <button onClick={() => setArea('composicoes')}>Minhas composições</button>}
      {tela}
    </div>
  )
}

export default App