// T44: lista "Minhas composições" (RN-37). T46: copiar uma composição da base (RN-42)
import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { formatarNumero } from '../formatar'

const NOVA_VAZIA = { codigo: '', descricao: '', unidade: '' }

function Composicoes({ aoAbrir }) {
  const [composicoes, setComposicoes] = useState([])
  const [nova, setNova] = useState(NOVA_VAZIA)
  const [duplicandoId, setDuplicandoId] = useState(null)
  const [codigoCopia, setCodigoCopia] = useState('')
  const [erro, setErro] = useState('')
  const [versao, setVersao] = useState(0)

  // T46: copiar do SINAPI ou da GOINFRA
  const [copiando, setCopiando] = useState(false)
  const [termo, setTermo] = useState('')
  const [resultados, setResultados] = useState([])
  const [buscando, setBuscando] = useState(false)
  const [escolhida, setEscolhida] = useState(null)

  useEffect(() => {
    async function carregar() {
      const { data, error } = await supabase
        .from('composicoes_proprias_calculadas')
        .select('id, codigo, descricao, unidade, qtd_itens, itens_sem_preco, custo_nao_desonerado, custo_desonerado, data_base')
        .order('codigo')
      if (error) setErro('Erro ao carregar composições: ' + error.message)
      else setComposicoes(data)
    }
    carregar()
  }, [versao])

  // T46: espera 300 ms sem digitar e ignora a resposta se o termo já mudou
  useEffect(() => {
    const limpo = termo.trim()
    if (limpo.length < 3) return
    let cancelada = false
    const espera = setTimeout(async () => {
      setBuscando(true)
      const { data, error } = await supabase.rpc('buscar_servico', { p_termo: limpo })
      if (cancelada) return
      setBuscando(false)
      if (error) { setErro('Erro na busca: ' + error.message); return }
      setResultados(data.filter((r) => r.fonte !== 'PRÓPRIA')) // para copiar uma CPU sua, use "Duplicar"
    }, 300)
    return () => { cancelada = true; clearTimeout(espera) }
  }, [termo])

  function trocarModo(copiar) {
    setErro('')
    setCopiando(copiar)
    setEscolhida(null)
    setTermo('')
    setResultados([])
    setBuscando(false)
    setNova(NOVA_VAZIA)
  }

  function escolher(r) {
    setErro('')
    setEscolhida(r)
    setNova({ ...nova, descricao: r.descricao, unidade: r.unidade })
    setTermo('')
    setResultados([])
  }

  function alterarCampo(e) {
    setNova({ ...nova, [e.target.name]: e.target.value })
  }

  async function criar(evento) {
    evento.preventDefault()
    setErro('')
    if (copiando && !escolhida) { setErro('Escolha a composição que vai ser copiada'); return }
    if (nova.codigo.trim() === '') { setErro('Informe o código da composição'); return }
    if (nova.descricao.trim() === '') { setErro('Informe a descrição da composição'); return }
    if (nova.unidade.trim() === '') { setErro('Informe a unidade da composição'); return }

    const { data, error } = copiando
      ? await supabase.rpc('copiar_composicao', {
          p_fonte: escolhida.fonte, p_codigo_base: escolhida.codigo,
          p_codigo: nova.codigo.trim(), p_descricao: nova.descricao.trim(),
        })
      : await supabase.from('composicoes_proprias')
          .insert({ codigo: nova.codigo.trim(), descricao: nova.descricao.trim(), unidade: nova.unidade.trim() })
          .select('id').single()
    if (error) {
      if (error.code === '23505') setErro(`Já existe uma composição com o código ${nova.codigo.trim()}`)
      else setErro('Erro ao criar composição: ' + error.message)
      return
    }
    aoAbrir(copiando ? data : data.id) // abre direto, para já mexer nos itens
  }

  function iniciarDuplicacao(c) {
    setErro('')
    setDuplicandoId(c.id)
    setCodigoCopia('')
  }

  async function duplicar() {
    setErro('')
    if (codigoCopia.trim() === '') { setErro('Informe o código da composição'); return }
    const { error } = await supabase.rpc('duplicar_composicao', {
      p_composicao_id: duplicandoId, p_codigo: codigoCopia.trim(),
    })
    if (error) {
      if (error.code === '23505') setErro(`Já existe uma composição com o código ${codigoCopia.trim()}`)
      else setErro('Erro ao duplicar: ' + error.message)
      return
    }
    setDuplicandoId(null)
    setVersao(versao + 1)
  }

  async function excluir(c) {
    setErro('')
    if (!window.confirm(`Excluir a composição ${c.codigo} e todos os itens dela? Os orçamentos que já a usam não mudam.`)) return
    const { error } = await supabase.from('composicoes_proprias').delete().eq('id', c.id)
    if (error) { setErro('Erro ao excluir: ' + error.message); return }
    setVersao(versao + 1)
  }

  function mostrarCusto(c, valor) {
    if (c.qtd_itens === 0) return 'sem itens'
    if (valor === null) return 'falta preço'
    return formatarNumero(valor)
  }

  const lista = termo.trim().length >= 3 ? resultados : []
  const grupos = ['SINAPI', 'GOINFRA']
    .map((fonte) => ({ fonte, linhas: lista.filter((r) => r.fonte === fonte) }))
    .filter((g) => g.linhas.length > 0)

  return (
    <div>
      <h1>Minhas composições</h1>
      <p><small>Use quando o serviço não existe no SINAPI nem na GOINFRA.</small></p>
      {erro && <p style={{ color: 'red' }}>{erro}</p>}

      {composicoes.length === 0 ? <p>Nenhuma composição cadastrada</p> : (
        <div className="planilha-area">
          <table className="planilha">
            <thead>
              <tr>
                <th>Código</th><th>Descrição</th><th>Unid.</th>
                <th className="num">Custo não deson. (R$)</th>
                <th className="num">Custo deson. (R$)</th>
                <th>Data-base</th><th></th>
              </tr>
            </thead>
            <tbody>
              {composicoes.map((c) => (
                <tr key={c.id}>
                  <td>{c.codigo}</td>
                  <td>{c.descricao}</td>
                  <td>{c.unidade}</td>
                  <td className="num">{mostrarCusto(c, c.custo_nao_desonerado)}</td>
                  <td className="num">{mostrarCusto(c, c.custo_desonerado)}</td>
                  <td>{c.data_base || '—'}</td>
                  <td>
                    {duplicandoId === c.id ? (
                      <>
                        <input value={codigoCopia} onChange={(e) => setCodigoCopia(e.target.value)}
                               placeholder="Código da cópia" autoFocus style={{ width: 150 }} />{' '}
                        <button onClick={duplicar}>Confirmar</button>{' '}
                        <button onClick={() => { setDuplicandoId(null); setErro('') }}>Cancelar</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => aoAbrir(c.id)}>Abrir</button>{' '}
                        <button onClick={() => iniciarDuplicacao(c)}>Duplicar</button>{' '}
                        <button onClick={() => excluir(c)}>Excluir</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Nova composição</h2>
      <p>
        <label><input type="radio" checked={!copiando} onChange={() => trocarModo(false)} /> Começar do zero</label>{' '}
        <label style={{ marginLeft: 16 }}>
          <input type="radio" checked={copiando} onChange={() => trocarModo(true)} /> Copiar do SINAPI ou da GOINFRA e adaptar
        </label>
      </p>
      <form onSubmit={criar}>
        {copiando && (
          <div className="busca-referencia" style={{ maxWidth: 700 }}>
            <p><b>Qual composição copiar?</b></p>
            <input value={termo} onChange={(e) => setTermo(e.target.value)}
                   placeholder="Código (ex.: 104658) ou palavras (ex.: piso podotátil)" style={{ width: '100%' }} />
            {buscando && <small>Buscando...</small>}
            {!buscando && termo.trim().length >= 3 && grupos.length === 0 && <small>Nada encontrado</small>}
            {grupos.length > 0 && (
              <ul className="resultados-busca">
                {grupos.map((g) => (
                  <Fragment key={g.fonte}>
                    <li className="titulo-fonte">{g.fonte} {g.linhas[0].data_base}</li>
                    {g.linhas.map((r) => (
                      <li key={r.codigo} onClick={() => escolher(r)}>
                        <b>{r.codigo}</b> — {r.descricao} ({r.unidade}) —{' '}
                        {r.preco_nao_desonerado === null ? 'sem preço' : 'R$ ' + formatarNumero(r.preco_nao_desonerado)}
                      </li>
                    ))}
                  </Fragment>
                ))}
              </ul>
            )}
            {escolhida && <p>Copiar: <b>{escolhida.fonte} {escolhida.codigo}</b> — {escolhida.descricao}</p>}
          </div>
        )}
        <p>Código</p>
        <input name="codigo" value={nova.codigo} onChange={alterarCampo} placeholder="Ex.: CPU001" style={{ width: 160 }} />
        <p>Descrição</p>
        <input name="descricao" value={nova.descricao} onChange={alterarCampo}
               placeholder="Ex.: Dreno em muro de contenção" style={{ width: '100%', maxWidth: 700 }} />
        <p>Unidade</p>
        <input name="unidade" value={nova.unidade} onChange={alterarCampo} placeholder="Ex.: m²"
               disabled={copiando} style={{ width: 160 }} />
        <br />
        <button type="submit" style={{ marginTop: 15 }}>{copiando ? 'Copiar composição' : 'Criar composição'}</button>
      </form>
    </div>
  )
}

export default Composicoes
