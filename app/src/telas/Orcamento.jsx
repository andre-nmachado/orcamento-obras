import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { formatarNumero, formatarQuantidade } from '../formatar'

const celula = { border: '1px solid #bbb', padding: '6px 8px' }
const numero = { ...celula, textAlign: 'right' }
const cabecalho = { ...celula, background: '#e8e8e8' }
const MSG_ETAPA_COM_ITENS = 'Não é possível excluir: há serviços adicionados na etapa'

function Orcamento({ orcamento, obra, aoVoltar }) {
  const [etapas, setEtapas] = useState([])
  const [itens, setItens] = useState([])
  const [total, setTotal] = useState(0)
  const [erro, setErro] = useState('')
  const [versao, setVersao] = useState(0)

  const [novaEtapa, setNovaEtapa] = useState('')
  const [editandoEtapaId, setEditandoEtapaId] = useState(null)
  const [editNomeEtapa, setEditNomeEtapa] = useState('')

  useEffect(() => {
    async function carregar() {
      const [resEtapas, resItens, resTotal] = await Promise.all([
        supabase.from('etapas_calculadas')
          .select('id, numero, nome, subtotal')
          .eq('orcamento_id', orcamento.id)
          .order('numero'),
        supabase.from('itens_calculados')
          .select('id, etapa_id, numero, fonte, codigo, data_base, descricao, unidade, quantidade, preco_unitario, total')
          .eq('orcamento_id', orcamento.id)
          .order('numero_etapa').order('numero_item'),
        supabase.from('orcamentos_calculados')
          .select('total')
          .eq('id', orcamento.id)
          .single(),
      ])
      const falha = resEtapas.error || resItens.error || resTotal.error
      if (falha) { setErro('Erro ao carregar o orçamento: ' + falha.message); return }
      setEtapas(resEtapas.data)
      setItens(resItens.data)
      setTotal(resTotal.data.total)
    }
    carregar()
  }, [orcamento.id, versao])

  async function criarEtapa(evento) {
    evento.preventDefault()
    setErro('')
    if (novaEtapa.trim() === '') { setErro('Informe o nome da etapa'); return }

    const { error } = await supabase
      .from('etapas').insert({ orcamento_id: orcamento.id, nome: novaEtapa.trim() })
    if (error) { setErro('Erro ao criar etapa: ' + error.message); return }

    setNovaEtapa('')
    setVersao(versao + 1)
  }

  function iniciarEdicaoEtapa(etapa) {
    setErro('')
    setEditandoEtapaId(etapa.id)
    setEditNomeEtapa(etapa.nome)
  }

  function cancelarEdicaoEtapa() {
    setEditandoEtapaId(null)
    setErro('')
  }

  async function salvarEtapa() {
    setErro('')
    if (editNomeEtapa.trim() === '') { setErro('Informe o nome da etapa'); return }

    const { error } = await supabase
      .from('etapas').update({ nome: editNomeEtapa.trim() }).eq('id', editandoEtapaId)
    if (error) { setErro('Erro ao salvar etapa: ' + error.message); return }

    setEditandoEtapaId(null)
    setVersao(versao + 1)
  }

  async function excluirEtapa(etapa) {
    setErro('')
    const temItens = itens.some((item) => item.etapa_id === etapa.id)
    if (temItens) { setErro(MSG_ETAPA_COM_ITENS); return }

    const { error } = await supabase.from('etapas').delete().eq('id', etapa.id)
    if (error) {
      if (error.code === '23503') setErro(MSG_ETAPA_COM_ITENS)
      else setErro('Erro ao excluir etapa: ' + error.message)
      return
    }
    setVersao(versao + 1)
  }

  return (
    <div>
      <button onClick={aoVoltar}>← Voltar para a obra</button>
      <h1>{orcamento.nome}</h1>
      <p>Obra: {obra.nome} — {obra.endereco}</p>
      {erro && <p style={{ color: 'red' }}>{erro}</p>}

      <table style={{ borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr>
            <th style={cabecalho}>Item</th>
            <th style={cabecalho}>Fonte</th>
            <th style={cabecalho}>Código</th>
            <th style={cabecalho}>Data-base</th>
            <th style={cabecalho}>Descrição</th>
            <th style={cabecalho}>Unid.</th>
            <th style={cabecalho}>Quant.</th>
            <th style={cabecalho}>Preço unit. (R$)</th>
            <th style={cabecalho}>Total (R$)</th>
          </tr>
        </thead>
        <tbody>
          {etapas.length === 0 && (
            <tr><td style={celula} colSpan={9}>Nenhuma etapa cadastrada</td></tr>
          )}

          {etapas.map((etapa) => (
            <Fragment key={etapa.id}>
              <tr style={{ fontWeight: 'bold', background: '#f5f5f5' }}>
                <td style={celula}>{etapa.numero}</td>
                <td style={celula} colSpan={3}></td>
                {editandoEtapaId === etapa.id ? (
                  <>
                    <td style={celula}>
                      <input value={editNomeEtapa} onChange={(e) => setEditNomeEtapa(e.target.value)} />
                    </td>
                    <td style={celula} colSpan={3}>
                      <button onClick={salvarEtapa}>Salvar</button>{' '}
                      <button onClick={cancelarEdicaoEtapa}>Cancelar</button>
                    </td>
                  </>
                ) : (
                  <>
                    <td style={celula}>{etapa.nome.toUpperCase()}</td>
                    <td style={celula} colSpan={3}>
                      <button onClick={() => iniciarEdicaoEtapa(etapa)}>Renomear</button>{' '}
                      <button onClick={() => excluirEtapa(etapa)}>Excluir</button>
                    </td>
                  </>
                )}
                <td style={numero}>{formatarNumero(etapa.subtotal)}</td>
              </tr>

              {itens.filter((item) => item.etapa_id === etapa.id).map((item) => (
                <tr key={item.id}>
                  <td style={celula}>{item.numero}</td>
                  <td style={celula}>{item.fonte}</td>
                  <td style={celula}>{item.codigo}</td>
                  <td style={celula}>{item.data_base}</td>
                  <td style={celula}>{item.descricao}</td>
                  <td style={celula}>{item.unidade}</td>
                  <td style={numero}>{formatarQuantidade(item.quantidade)}</td>
                  <td style={numero}>{formatarNumero(item.preco_unitario)}</td>
                  <td style={numero}>{formatarNumero(item.total)}</td>
                </tr>
              ))}
            </Fragment>
          ))}

          <tr style={{ fontWeight: 'bold' }}>
            <td style={celula} colSpan={7}></td>
            <td style={numero}>TOTAL</td>
            <td style={numero}>{formatarNumero(total)}</td>
          </tr>
        </tbody>
      </table>

      <form onSubmit={criarEtapa} style={{ marginTop: 20 }}>
        <p>Nova etapa</p>
        <input value={novaEtapa} onChange={(e) => setNovaEtapa(e.target.value)} placeholder="Ex.: Serviços Preliminares" />{' '}
        <button type="submit">Adicionar etapa</button>
      </form>
    </div>
  )
}

export default Orcamento