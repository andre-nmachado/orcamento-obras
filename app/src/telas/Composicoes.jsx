// T44: lista "Minhas composições" (RN-37)
import { useEffect, useState } from 'react'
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

  function alterarCampo(e) {
    setNova({ ...nova, [e.target.name]: e.target.value })
  }

  async function criar(evento) {
    evento.preventDefault()
    setErro('')
    if (nova.codigo.trim() === '') { setErro('Informe o código da composição'); return }
    if (nova.descricao.trim() === '') { setErro('Informe a descrição da composição'); return }
    if (nova.unidade.trim() === '') { setErro('Informe a unidade da composição'); return }

    const { data, error } = await supabase.from('composicoes_proprias')
      .insert({ codigo: nova.codigo.trim(), descricao: nova.descricao.trim(), unidade: nova.unidade.trim() })
      .select('id').single()
    if (error) {
      if (error.code === '23505') setErro(`Já existe uma composição com o código ${nova.codigo.trim()}`)
      else setErro('Erro ao criar composição: ' + error.message)
      return
    }
    aoAbrir(data.id) // abre direto, para já adicionar os itens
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
      <form onSubmit={criar}>
        <p>Código</p>
        <input name="codigo" value={nova.codigo} onChange={alterarCampo} placeholder="Ex.: CPU001" style={{ width: 160 }} />
        <p>Descrição</p>
        <input name="descricao" value={nova.descricao} onChange={alterarCampo}
               placeholder="Ex.: Dreno em muro de contenção" style={{ width: '100%', maxWidth: 700 }} />
        <p>Unidade</p>
        <input name="unidade" value={nova.unidade} onChange={alterarCampo} placeholder="Ex.: m²" style={{ width: 160 }} />
        <br />
        <button type="submit" style={{ marginTop: 15 }}>Criar composição</button>
      </form>
    </div>
  )
}

export default Composicoes
