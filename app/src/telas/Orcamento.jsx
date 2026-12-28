import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { formatarNumero, formatarQuantidade } from '../formatar'
import { exportarExcel } from '../exportarExcel'

const fundoJanela = {
  position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.4)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10,
}
const caixaJanela = {
  background: 'white', padding: 24, borderRadius: 8, width: 520,
  maxWidth: '90vw', maxHeight: '90vh', overflowY: 'auto',
}
const caixaMenu = {
  position: 'absolute', right: 0, top: '100%', marginTop: 4, zIndex: 5,
  background: 'white', border: '1px solid #bbb', borderRadius: 6,
  padding: 6, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 180,
}
const MSG_ETAPA_COM_ITENS = 'Não é possível excluir: há serviços adicionados na etapa'
const FORMATO_DATA_BASE = /^(0[1-9]|1[0-2])\/[0-9]{4}$/

const ITEM_VAZIO = {
  etapa_id: '', fonte: '', data_base: '', codigo: '', descricao: '',
  unidade: '', quantidade: '', preco_unitario: '', memoria_calculo: '',
}

function casasDecimais(texto) {
  return texto.includes('.') ? texto.split('.')[1].length : 0
}

function validarItem(item) {
  if (item.etapa_id === '') return 'Selecione a etapa do item'
  if (item.fonte.trim() === '') return 'Informe a fonte do item'
  if (!FORMATO_DATA_BASE.test(item.data_base.trim())) return 'Informe a data-base no formato MM/AAAA (ex.: 10/2026)'
  if (item.descricao.trim() === '') return 'Informe a descrição do item'
  if (item.unidade.trim() === '') return 'Informe a unidade do item'
  if (item.quantidade === '') return 'Informe a quantidade do item'
  if (Number(item.quantidade) <= 0) return 'A quantidade deve ser maior que zero'
  if (item.preco_unitario === '') return 'Informe o preço unitário do item'
  if (Number(item.preco_unitario) <= 0) return 'O preço unitário deve ser maior que zero'
  if (casasDecimais(item.preco_unitario) > 2) return 'O preço unitário deve ter no máximo 2 casas decimais'
  return ''
}

function validarBdi(texto) {
  if (texto === '') return 'Informe o BDI'
  if (Number(texto) < 0) return 'O BDI não pode ser negativo'
  if (casasDecimais(texto) > 2) return 'O BDI deve ter no máximo 2 casas decimais'
  return ''
}

function dadosParaGravar(item) {
  return {
    etapa_id: Number(item.etapa_id),
    fonte: item.fonte.trim(),
    data_base: item.data_base.trim(),
    codigo: item.codigo.trim() || null,
    descricao: item.descricao.trim(),
    unidade: item.unidade.trim(),
    quantidade: item.quantidade,
    preco_unitario: item.preco_unitario,
    memoria_calculo: item.memoria_calculo.trim() || null,
  }
}

function Orcamento({ orcamento, obra, aoVoltar }) {
  const [etapas, setEtapas] = useState([])
  const [itens, setItens] = useState([])
  const [total, setTotal] = useState(0)
  const [bdi, setBdi] = useState(0)
  const [editandoBdi, setEditandoBdi] = useState(false)
  const [novoBdi, setNovoBdi] = useState('')
  const [regime, setRegime] = useState('nao_desonerado')

  // T29: busca no SINAPI dentro da janela de serviço
  const [termoSinapi, setTermoSinapi] = useState('')
  const [resultadosSinapi, setResultadosSinapi] = useState([])
  const [buscandoSinapi, setBuscandoSinapi] = useState(false)
  const [erro, setErro] = useState('')
  const [versao, setVersao] = useState(0)

  const [novaEtapa, setNovaEtapa] = useState('')
  const [editandoEtapaId, setEditandoEtapaId] = useState(null)
  const [editNomeEtapa, setEditNomeEtapa] = useState('')

  const [novoItem, setNovoItem] = useState(ITEM_VAZIO)
  const [itemAbertoId, setItemAbertoId] = useState(null)
  const [editandoItem, setEditandoItem] = useState(null)

  // T21: menu do botão "+ Adicionar" e janela ('etapa', 'item' ou null)
  const [menuAberto, setMenuAberto] = useState(false)
  const [janela, setJanela] = useState(null)

  useEffect(() => {
    async function carregar() {
      const [resEtapas, resItens, resTotal] = await Promise.all([
        supabase.from('etapas_calculadas')
          .select('id, numero, nome, subtotal')
          .eq('orcamento_id', orcamento.id)
          .order('numero'),
        supabase.from('itens_calculados')
          .select('id, etapa_id, numero, fonte, codigo, data_base, descricao, unidade, quantidade, preco_unitario, memoria_calculo, preco_com_bdi, total')
          .eq('orcamento_id', orcamento.id)
          .order('numero_etapa').order('numero_item'),
        supabase.from('orcamentos_calculados')
          .select('total, bdi, regime')
          .eq('id', orcamento.id)
          .single(),
      ])
      const falha = resEtapas.error || resItens.error || resTotal.error
      if (falha) { setErro('Erro ao carregar o orçamento: ' + falha.message); return }
      setEtapas(resEtapas.data)
      setItens(resItens.data)
      setTotal(resTotal.data.total)
      setBdi(resTotal.data.bdi)
      setRegime(resTotal.data.regime)
    }
    carregar()
  }, [orcamento.id, versao])

  // Espera o usuário parar de digitar (300 ms) antes de buscar
  useEffect(() => {
    const termo = termoSinapi.trim()
    if (termo.length < 3) { setResultadosSinapi([]); return }
    const espera = setTimeout(async () => {
      setBuscandoSinapi(true)
      const { data, error } = await supabase.rpc('buscar_sinapi', { p_termo: termo })
      setBuscandoSinapi(false)
      if (error) { setErro('Erro na busca do SINAPI: ' + error.message); return }
      setResultadosSinapi(data)
    }, 300)
    return () => clearTimeout(espera)
  }, [termoSinapi])

  // ---------- BDI (T22) ----------
  function iniciarEdicaoBdi() {
    setErro('')
    setNovoBdi(String(bdi))
    setEditandoBdi(true)
  }

  function cancelarEdicaoBdi() {
    setEditandoBdi(false)
    setErro('')
  }

  async function salvarBdi() {
    setErro('')
    const problema = validarBdi(novoBdi)
    if (problema) { setErro(problema); return }
    const { error } = await supabase
      .from('orcamentos').update({ bdi: novoBdi }).eq('id', orcamento.id)
    if (error) { setErro('Erro ao salvar o BDI: ' + error.message); return }
    setEditandoBdi(false)
    setVersao(versao + 1)
  }

  // ---------- Exportar para Excel (T27) ----------
  async function baixarExcel() {
    setErro('')
    try {
      await exportarExcel({ orcamento, obra, bdi, etapas, itens, total })
    } catch (e) {
      setErro('Erro ao gerar o Excel: ' + e.message)
    }
  }

  // ---------- Menu e janela (T21) ----------
  function abrirJanela(tipo) {
    setErro('')
    setMenuAberto(false)
    setJanela(tipo)
  }

  // ---------- Regime e SINAPI (T28/T29) ----------
  async function alterarRegime(e) {
    setErro('')
    const novo = e.target.value
    const { error } = await supabase.from('orcamentos').update({ regime: novo }).eq('id', orcamento.id)
    if (error) { setErro('Erro ao salvar o regime: ' + error.message); return }
    setVersao(versao + 1)
  }

  function precoDoRegime(c) {
    return regime === 'desonerado' ? c.preco_desonerado : c.preco_nao_desonerado
  }

  function escolherComposicao(c) {
    const preco = precoDoRegime(c)
    setNovoItem({
      ...novoItem,
      fonte: 'SINAPI',
      codigo: c.codigo,
      data_base: c.data_base,
      descricao: c.descricao,
      unidade: c.unidade,
      preco_unitario: preco === null ? '' : String(preco),
    })
    setTermoSinapi('')
    setResultadosSinapi([])
  }

  function fecharJanela() {
    setTermoSinapi('')
    setResultadosSinapi([])
    setJanela(null)
    setNovaEtapa('')
    setEditandoItem(null)
    setNovoItem(ITEM_VAZIO)
    setErro('')
  }

  // ---------- Etapas (T14) ----------
  async function criarEtapa(evento) {
    evento.preventDefault()
    setErro('')
    if (novaEtapa.trim() === '') { setErro('Informe o nome da etapa'); return }
    const { error } = await supabase
      .from('etapas').insert({ orcamento_id: orcamento.id, nome: novaEtapa.trim() })
    if (error) { setErro('Erro ao criar etapa: ' + error.message); return }
    fecharJanela()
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
    if (itens.some((item) => item.etapa_id === etapa.id)) { setErro(MSG_ETAPA_COM_ITENS); return }
    const { error } = await supabase.from('etapas').delete().eq('id', etapa.id)
    if (error) {
      if (error.code === '23503') setErro(MSG_ETAPA_COM_ITENS)
      else setErro('Erro ao excluir etapa: ' + error.message)
      return
    }
    setVersao(versao + 1)
  }

  // ---------- Itens (T15 e T16) ----------
  function alterarCampoItem(e) {
    setNovoItem({ ...novoItem, [e.target.name]: e.target.value })
  }

  function abrirOuFecharItem(item) {
    setItemAbertoId(itemAbertoId === item.id ? null : item.id)
  }

  function iniciarEdicaoItem(item) {
    setErro('')
    setEditandoItem(item)
    setNovoItem({
      etapa_id: String(item.etapa_id),
      fonte: item.fonte,
      data_base: item.data_base,
      codigo: item.codigo || '',
      descricao: item.descricao,
      unidade: item.unidade,
      quantidade: String(item.quantidade),
      preco_unitario: String(item.preco_unitario),
      memoria_calculo: item.memoria_calculo || '',
    })
    setJanela('item')
  }

  async function salvarItem(evento) {
    evento.preventDefault()
    setErro('')
    const problema = validarItem(novoItem)
    if (problema) { setErro(problema); return }

    const dados = dadosParaGravar(novoItem)
    const { error } = editandoItem
      ? await supabase.from('itens').update(dados).eq('id', editandoItem.id)
      : await supabase.from('itens').insert(dados)
    if (error) { setErro('Erro ao salvar item: ' + error.message); return }

    fecharJanela()
    setVersao(versao + 1)
  }

  async function excluirItem(item) {
    setErro('')
    if (!window.confirm(`Excluir o item ${item.numero} - ${item.descricao}?`)) return

    const { error } = await supabase.from('itens').delete().eq('id', item.id)
    if (error) { setErro('Erro ao excluir item: ' + error.message); return }

    setItemAbertoId(null)
    setVersao(versao + 1)
  }

  return (
    <div>
      <button onClick={aoVoltar}>← Voltar para a obra</button>
      <h1>{orcamento.nome}</h1>
      <p>Obra: {obra.nome} — {obra.endereco}</p>
      <p>
        <b>BDI:</b>{' '}
        {editandoBdi ? (
          <>
            <input type="number" step="any" value={novoBdi} onChange={(e) => setNovoBdi(e.target.value)}
                   style={{ width: 80 }} autoFocus /> %{' '}
            <button onClick={salvarBdi}>Salvar</button>{' '}
            <button onClick={cancelarEdicaoBdi}>Cancelar</button>
          </>
        ) : (
          <>
            {formatarNumero(bdi)}%{' '}
            <button onClick={iniciarEdicaoBdi}>Alterar BDI</button>
          </>
        )}
        {' · '}<b>Regime:</b>{' '}
        <select value={regime} onChange={alterarRegime}>
          <option value="nao_desonerado">Não desonerado</option>
          <option value="desonerado">Desonerado</option>
        </select>
      </p>
      {erro && !janela && <p style={{ color: 'red' }}>{erro}</p>}

      <div className="planilha-area">
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 8 }}>
        <button onClick={baixarExcel}>Exportar Excel</button>
        <div style={{ position: 'relative' }}>
          <button onClick={() => setMenuAberto(!menuAberto)}>+ Adicionar</button>
          {menuAberto && (
            <div style={caixaMenu}>
              <button onClick={() => abrirJanela('etapa')}>Etapa</button>
              <button onClick={() => abrirJanela('item')} disabled={etapas.length === 0}>Serviço</button>
              {etapas.length === 0 && (
                <small style={{ color: '#888' }}>Crie uma etapa primeiro</small>
              )}
            </div>
          )}
        </div>
      </div>

      <table className="planilha">
        <thead>
          <tr>
            <th>Item</th>
            <th>Fonte</th>
            <th>Código</th>
            <th>Data-base</th>
            <th>Descrição</th>
            <th>Unid.</th>
            <th className="num">Quant.</th>
            <th className="num">Preço unit. (R$)</th>
            <th className="num">Preço unit. c/ BDI (R$)</th>
            <th className="num">Total c/ BDI (R$)</th>
          </tr>
        </thead>
        <tbody>
          {etapas.length === 0 && (
            <tr><td colSpan={10}>Nenhuma etapa cadastrada</td></tr>
          )}

          {etapas.map((etapa) => (
            <Fragment key={etapa.id}>
              <tr className="linha-etapa">
                <td>{etapa.numero}</td>
                <td colSpan={3}></td>
                {editandoEtapaId === etapa.id ? (
                  <>
                    <td>
                      <input value={editNomeEtapa} onChange={(e) => setEditNomeEtapa(e.target.value)} />
                    </td>
                    <td colSpan={4}>
                      <button onClick={salvarEtapa}>Salvar</button>{' '}
                      <button onClick={cancelarEdicaoEtapa}>Cancelar</button>
                    </td>
                  </>
                ) : (
                  <>
                    <td>{etapa.nome.toUpperCase()}</td>
                    <td colSpan={4}>
                      <button onClick={() => iniciarEdicaoEtapa(etapa)}>Renomear</button>{' '}
                      <button onClick={() => excluirEtapa(etapa)}>Excluir</button>
                    </td>
                  </>
                )}
                <td className="num">{formatarNumero(etapa.subtotal)}</td>
              </tr>

              {itens.filter((item) => item.etapa_id === etapa.id).map((item) => (
                <Fragment key={item.id}>
                  <tr onClick={() => abrirOuFecharItem(item)}
                      className={itemAbertoId === item.id ? 'linha-item aberto' : 'linha-item'}>
                    <td>{item.numero}</td>
                    <td>{item.fonte}</td>
                    <td>{item.codigo}</td>
                    <td>{item.data_base}</td>
                    <td>{item.descricao}</td>
                    <td>{item.unidade}</td>
                    <td className="num">{formatarQuantidade(item.quantidade)}</td>
                    <td className="num">{formatarNumero(item.preco_unitario)}</td>
                    <td className="num">{formatarNumero(item.preco_com_bdi)}</td>
                    <td className="num">{formatarNumero(item.total)}</td>
                  </tr>
                  {itemAbertoId === item.id && (
                    <tr className="linha-detalhe">
                      <td colSpan={10}>
                        <b>Memória de cálculo:</b> {item.memoria_calculo || '(não informada)'}
                        <div style={{ marginTop: 8 }}>
                          <button onClick={() => iniciarEdicaoItem(item)}>Editar</button>{' '}
                          <button onClick={() => excluirItem(item)}>Excluir</button>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </Fragment>
          ))}

          <tr className="linha-total">
            <td colSpan={8}></td>
            <td className="num">TOTAL c/ BDI</td>
            <td className="num">{formatarNumero(total)}</td>
          </tr>
        </tbody>
      </table>

      </div>

      {janela && (
        <div style={fundoJanela}>
          <div style={caixaJanela}>
            {janela === 'etapa' && (
              <form onSubmit={criarEtapa}>
                <h3 style={{ marginTop: 0 }}>Nova etapa</h3>
                {erro && <p style={{ color: 'red' }}>{erro}</p>}
                <input value={novaEtapa} onChange={(e) => setNovaEtapa(e.target.value)}
                       placeholder="Ex.: Serviços Preliminares" style={{ width: '100%' }} autoFocus />
                <div style={{ marginTop: 16 }}>
                  <button type="submit">Adicionar etapa</button>{' '}
                  <button type="button" onClick={fecharJanela}>Cancelar</button>
                </div>
              </form>
            )}

            {janela === 'item' && (
              <form onSubmit={salvarItem}>
                <h3 style={{ marginTop: 0 }}>{editandoItem ? `Editando item ${editandoItem.numero}` : 'Novo serviço'}</h3>
                {erro && <p style={{ color: 'red' }}>{erro}</p>}

                <p>Etapa</p>
                <select name="etapa_id" value={novoItem.etapa_id} onChange={alterarCampoItem}
                        disabled={editandoItem !== null} autoFocus>
                  <option value="">Selecione...</option>
                  {etapas.map((etapa) => (
                    <option key={etapa.id} value={etapa.id}>{etapa.numero}. {etapa.nome}</option>
                  ))}
                </select>

                <div className="busca-sinapi">
                  <p><b>Buscar no SINAPI</b> ({regime === 'desonerado' ? 'desonerado' : 'não desonerado'})</p>
                  <input value={termoSinapi} onChange={(e) => setTermoSinapi(e.target.value)}
                         placeholder="Código (ex.: 94990) ou palavras (ex.: calçada concreto)" style={{ width: '100%' }} />
                  {buscandoSinapi && <small>Buscando...</small>}
                  {!buscandoSinapi && termoSinapi.trim().length >= 3 && resultadosSinapi.length === 0 && (
                    <small>Nenhuma composição encontrada</small>
                  )}
                  {resultadosSinapi.length > 0 && (
                    <ul className="resultados-sinapi">
                      {resultadosSinapi.map((c) => (
                        <li key={c.codigo} onClick={() => escolherComposicao(c)}>
                          <b>{c.codigo}</b> — {c.descricao} ({c.unidade}) —{' '}
                          {precoDoRegime(c) === null ? 'sem preço' : 'R$ ' + formatarNumero(precoDoRegime(c))}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <p>Fonte</p>
                <input name="fonte" value={novoItem.fonte} onChange={alterarCampoItem} placeholder="Ex.: SINAPI" />

                <p>Data-base (MM/AAAA)</p>
                <input name="data_base" value={novoItem.data_base} onChange={alterarCampoItem} placeholder="Ex.: 10/2026" />

                <p>Código (opcional)</p>
                <input name="codigo" value={novoItem.codigo} onChange={alterarCampoItem} placeholder="Ex.: 89526" />

                <p>Descrição</p>
                <input name="descricao" value={novoItem.descricao} onChange={alterarCampoItem} style={{ width: '100%' }} />

                <p>Unidade</p>
                <input name="unidade" value={novoItem.unidade} onChange={alterarCampoItem} placeholder="Ex.: m²" />

                <p>Quantidade</p>
                <input name="quantidade" type="number" step="any" value={novoItem.quantidade} onChange={alterarCampoItem} />

                <p>Preço unitário (R$, sem separador de milhar)</p>
                <input name="preco_unitario" type="number" step="any" value={novoItem.preco_unitario} onChange={alterarCampoItem} />

                <p>Memória de cálculo (opcional)</p>
                <textarea name="memoria_calculo" value={novoItem.memoria_calculo} onChange={alterarCampoItem} rows={3} style={{ width: '100%' }} />

                <br />
                <button type="submit" style={{ marginTop: 10 }}>
                  {editandoItem ? 'Salvar alterações' : 'Adicionar serviço'}
                </button>{' '}
                <button type="button" onClick={fecharJanela}>Cancelar</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default Orcamento