import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { formatarNumero, formatarQuantidade } from '../formatar'
import { exportarExcel } from '../exportarExcel'
import { resumirReferencias } from '../referencias'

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

  // T35: dados do responsável técnico (opcionais)
  const RESPONSAVEL_VAZIO = { responsavel_tecnico: '', registro_profissional: '', orgao: '' }
  const [responsavel, setResponsavel] = useState(RESPONSAVEL_VAZIO)
  const [editandoResponsavel, setEditandoResponsavel] = useState(false)
  const [novoResponsavel, setNovoResponsavel] = useState(RESPONSAVEL_VAZIO)

  // T29/T40/T45: busca no SINAPI, na GOINFRA e nas composições próprias, na janela de serviço
  const [termoBusca, setTermoBusca] = useState('')
  const [resultadosBusca, setResultadosBusca] = useState([])
  const [buscando, setBuscando] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [versao, setVersao] = useState(0)

  // Fase C: Curva ABC (T31), comparativo de regimes (T32) e atualização de preços (T33)
  const [curvaAbc, setCurvaAbc] = useState([])
  const [bdiNaoDesonerado, setBdiNaoDesonerado] = useState('')
  const [bdiDesonerado, setBdiDesonerado] = useState('')
  const [comparativo, setComparativo] = useState(null)
  const [previa, setPrevia] = useState([])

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
      const [resEtapas, resItens, resTotal, resResp] = await Promise.all([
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
        supabase.from('orcamentos')
          .select('responsavel_tecnico, registro_profissional, orgao')
          .eq('id', orcamento.id)
          .single(),
      ])
      const falha = resEtapas.error || resItens.error || resTotal.error || resResp.error
      if (falha) { setErro('Erro ao carregar o orçamento: ' + falha.message); return }
      setEtapas(resEtapas.data)
      setItens(resItens.data)
      setTotal(resTotal.data.total)
      setBdi(resTotal.data.bdi)
      setRegime(resTotal.data.regime)
      setResponsavel({
        responsavel_tecnico: resResp.data.responsavel_tecnico || '',
        registro_profissional: resResp.data.registro_profissional || '',
        orgao: resResp.data.orgao || '',
      })
    }
    carregar()
  }, [orcamento.id, versao])

  // Espera o usuário parar de digitar (300 ms) antes de buscar
  useEffect(() => {
    const termo = termoBusca.trim()
    if (termo.length < 3) return // com menos de 3 caracteres a lista nem aparece (ver listaBusca)
    const espera = setTimeout(async () => {
      setBuscando(true)
      const { data, error } = await supabase.rpc('buscar_servico', { p_termo: termo })
      setBuscando(false)
      if (error) { setErro('Erro na busca: ' + error.message); return }
      setResultadosBusca(data)
    }, 300)
    return () => clearTimeout(espera)
  }, [termoBusca])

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

  // ---------- Responsável técnico (T35) ----------
  function iniciarEdicaoResponsavel() {
    setErro(''); setAviso('')
    setNovoResponsavel(responsavel)
    setEditandoResponsavel(true)
  }

  async function salvarResponsavel() {
    setErro('')
    const { error } = await supabase.from('orcamentos').update({
      responsavel_tecnico: novoResponsavel.responsavel_tecnico.trim() || null,
      registro_profissional: novoResponsavel.registro_profissional.trim() || null,
      orgao: novoResponsavel.orgao.trim() || null,
    }).eq('id', orcamento.id)
    if (error) { setErro('Erro ao salvar o responsável: ' + error.message); return }
    setEditandoResponsavel(false)
    setVersao(versao + 1)
  }

  function alterarCampoResponsavel(e) {
    setNovoResponsavel({ ...novoResponsavel, [e.target.name]: e.target.value })
  }

  // ---------- Imprimir / PDF (T36) ----------
  function imprimir() {
    setErro(''); setAviso('')
    setItemAbertoId(null)
    setTimeout(() => window.print(), 0)
  }

  // ---------- Exportar para Excel (T27) ----------
  async function baixarExcel() {
    setErro('')
    try {
      await exportarExcel({ orcamento, obra, bdi, etapas, itens, total, referencias, regimeTexto })
    } catch (e) {
      setErro('Erro ao gerar o Excel: ' + e.message)
    }
  }

  // ---------- Curva ABC (T31) ----------
  async function abrirCurvaAbc() {
    setErro(''); setAviso('')
    const { data, error } = await supabase.rpc('curva_abc', { p_orcamento_id: orcamento.id })
    if (error) { setErro('Erro ao gerar a Curva ABC: ' + error.message); return }
    setCurvaAbc(data)
    setJanela('abc')
  }

  // ---------- Comparativo de regimes (T32) ----------
  function abrirComparativo() {
    setErro(''); setAviso('')
    setBdiNaoDesonerado(String(bdi))
    setBdiDesonerado(String(bdi))
    setComparativo(null)
    setJanela('comparar')
  }

  async function comparar(evento) {
    evento.preventDefault()
    setErro('')
    const problema = validarBdi(bdiNaoDesonerado) || validarBdi(bdiDesonerado)
    if (problema) { setErro(problema); return }
    const { data, error } = await supabase.rpc('comparar_regimes', {
      p_orcamento_id: orcamento.id,
      p_bdi_nao_desonerado: bdiNaoDesonerado,
      p_bdi_desonerado: bdiDesonerado,
    })
    if (error) { setErro('Erro no comparativo: ' + error.message); return }
    setComparativo(data[0])
  }

  // ---------- Atualizar preços (T33/T40) ----------
  async function abrirAtualizacao() {
    setErro(''); setAviso('')
    const { data, error } = await supabase.rpc('previa_atualizacao', { p_orcamento_id: orcamento.id })
    if (error) { setErro('Erro ao preparar a atualização: ' + error.message); return }
    setPrevia(data)
    setJanela('atualizar')
  }

  async function confirmarAtualizacao() {
    setErro('')
    const { data, error } = await supabase.rpc('atualizar_precos', { p_orcamento_id: orcamento.id })
    if (error) { setErro('Erro ao atualizar os preços: ' + error.message); return }
    fecharJanela()
    setAviso(`${data} ${data === 1 ? 'item atualizado' : 'itens atualizados'} para a base atual.`)
    setVersao(versao + 1)
  }

  // ---------- Menu e janela (T21) ----------
  function abrirJanela(tipo) {
    setErro(''); setAviso('')
    setMenuAberto(false)
    setJanela(tipo)
  }

  // ---------- Regime e busca nas bases (T28/T29/T40) ----------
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
    // T45: CPU sem itens ou com item sem preço ainda não tem custo (RN-42)
    if (c.fonte === 'PRÓPRIA' && preco === null) {
      setErro(`A composição ${c.codigo} ainda não tem custo. Complete os itens em "Minhas composições".`)
      return
    }
    setErro('')
    setNovoItem({
      ...novoItem,
      fonte: c.fonte,
      codigo: c.codigo,
      data_base: c.data_base,
      descricao: c.descricao,
      unidade: c.unidade,
      preco_unitario: preco === null ? '' : String(preco),
    })
    setTermoBusca('')
    setResultadosBusca([])
  }

  function fecharJanela() {
    setTermoBusca('')
    setResultadosBusca([])
    setJanela(null)
    setCurvaAbc([])
    setComparativo(null)
    setPrevia([])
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

  const regimeTexto = regime === 'desonerado' ? 'Desonerado' : 'Não desonerado'
  const listaBusca = termoBusca.trim().length >= 3 ? resultadosBusca : []
  // T40/T45: separa os resultados por fonte, nesta ordem (RN-26 e RN-40)
  const gruposBusca = ['SINAPI', 'GOINFRA', 'PRÓPRIA']
    .map((fonte) => ({ fonte, composicoes: listaBusca.filter((c) => c.fonte === fonte) }))
    .filter((g) => g.composicoes.length > 0)
  const referencias = resumirReferencias(itens)

  return (
    <div>
      {/* T36: cabeçalho que só aparece na impressão / PDF */}
      <div className="so-impressao cabecalho-impressao">
        {responsavel.orgao && <p className="orgao">{responsavel.orgao}</p>}
        <h2>PLANILHA ORÇAMENTÁRIA</h2>
        <p><b>Obra:</b> {obra.nome} — {obra.endereco}</p>
        <p><b>Orçamento:</b> {orcamento.nome} · <b>Regime:</b> {regimeTexto} · <b>BDI:</b> {formatarNumero(bdi)}%</p>
        {referencias && <p><b>Referências:</b> {referencias}</p>}
        <p>
          <b>Responsável técnico:</b> {responsavel.responsavel_tecnico || '(não informado)'}
          {responsavel.registro_profissional && <> · <b>Registro:</b> {responsavel.registro_profissional}</>}
          {' · '}<b>Emitido em:</b> {new Date().toLocaleDateString('pt-BR')}
        </p>
      </div>

      <div className="nao-imprimir">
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
      <p>
        <b>Responsável técnico:</b>{' '}
        {editandoResponsavel ? (
          <>
            <input name="responsavel_tecnico" value={novoResponsavel.responsavel_tecnico}
                   onChange={alterarCampoResponsavel} placeholder="Nome" autoFocus />{' '}
            <input name="registro_profissional" value={novoResponsavel.registro_profissional}
                   onChange={alterarCampoResponsavel} placeholder="CREA/CAU (ex.: CREA-GO 12345/D)" />{' '}
            <input name="orgao" value={novoResponsavel.orgao}
                   onChange={alterarCampoResponsavel} placeholder="Órgão ou empresa" />{' '}
            <button onClick={salvarResponsavel}>Salvar</button>{' '}
            <button onClick={() => { setEditandoResponsavel(false); setErro('') }}>Cancelar</button>
          </>
        ) : (
          <>
            {responsavel.responsavel_tecnico || '(não informado)'}
            {responsavel.registro_profissional && ` · ${responsavel.registro_profissional}`}
            {responsavel.orgao && ` · ${responsavel.orgao}`}{' '}
            <button onClick={iniciarEdicaoResponsavel}>Editar dados</button>
          </>
        )}
      </p>
      {referencias && <p><b>Referências:</b> {referencias}</p>}
      {erro && !janela && <p style={{ color: 'red' }}>{erro}</p>}
      {aviso && !janela && <p className="aviso">{aviso}</p>}
      </div>

      <div className="planilha-area">
      <div className="nao-imprimir" style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        <button onClick={abrirCurvaAbc} disabled={itens.length === 0}>Curva ABC</button>
        <button onClick={abrirComparativo} disabled={itens.length === 0}>Comparar regimes</button>
        <button onClick={abrirAtualizacao} disabled={itens.length === 0}>Atualizar preços</button>
        <button onClick={imprimir}>Imprimir / PDF</button>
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
            <tr><td colSpan={9}>Nenhuma etapa cadastrada</td></tr>
          )}

          {etapas.map((etapa) => (
            <Fragment key={etapa.id}>
              <tr className="linha-etapa">
                <td>{etapa.numero}</td>
                <td colSpan={2}></td>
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
                    <td>{item.descricao}</td>
                    <td>{item.unidade}</td>
                    <td className="num">{formatarQuantidade(item.quantidade)}</td>
                    <td className="num">{formatarNumero(item.preco_unitario)}</td>
                    <td className="num">{formatarNumero(item.preco_com_bdi)}</td>
                    <td className="num">{formatarNumero(item.total)}</td>
                  </tr>
                  {itemAbertoId === item.id && (
                    <tr className="linha-detalhe">
                      <td colSpan={9}>
                        <b>Data-base:</b> {item.data_base}<br />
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
            <td colSpan={7}></td>
            <td className="num">TOTAL c/ BDI</td>
            <td className="num">{formatarNumero(total)}</td>
          </tr>
        </tbody>
      </table>

      </div>

      {/* T36: assinatura, só na impressão */}
      <div className="so-impressao assinatura">
        <div className="linha-assinatura"></div>
        <p>{responsavel.responsavel_tecnico || 'Responsável técnico'}</p>
        {responsavel.registro_profissional && <p>{responsavel.registro_profissional}</p>}
      </div>

      {janela && (
        <div style={fundoJanela} className="nao-imprimir">
          <div style={['abc', 'atualizar'].includes(janela) ? { ...caixaJanela, width: 960 } : caixaJanela}>
            {janela === 'abc' && (
              <>
                <h3 style={{ marginTop: 0 }}>Curva ABC — {orcamento.nome}</h3>
                <p><small>Valores com BDI. Serviços com a mesma fonte e o mesmo código foram somados.
                  Classe A: até 80% do total · B: de 80% a 95% · C: o restante.</small></p>
                <div className="planilha-area">
                  <table className="planilha">
                    <thead>
                      <tr>
                        <th>#</th><th>Fonte</th><th>Código</th><th>Descrição</th><th>Unid.</th>
                        <th className="num">Quant.</th><th className="num">Total c/ BDI (R$)</th>
                        <th className="num">%</th><th className="num">% acum.</th><th>Classe</th>
                      </tr>
                    </thead>
                    <tbody>
                      {curvaAbc.map((g) => (
                        <tr key={g.posicao} className={'classe-' + g.classe.toLowerCase()}>
                          <td>{g.posicao}</td>
                          <td>{g.fonte}</td>
                          <td>{g.codigo}</td>
                          <td>{g.descricao}</td>
                          <td>{g.unidade}</td>
                          <td className="num">{formatarQuantidade(g.quantidade)}</td>
                          <td className="num">{formatarNumero(g.total)}</td>
                          <td className="num">{formatarNumero(g.percentual)}</td>
                          <td className="num">{formatarNumero(g.acumulado)}</td>
                          <td><b>{g.classe}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ marginTop: 16 }}>
                  <button type="button" onClick={fecharJanela}>Fechar</button>
                </div>
              </>
            )}

            {janela === 'comparar' && (
              <form onSubmit={comparar}>
                <h3 style={{ marginTop: 0 }}>Comparar regimes</h3>
                <p><small>Usa os preços atuais do SINAPI, da GOINFRA e das composições próprias nos dois regimes. Itens de outras fontes
                  (ou cujo código não está na base) entram com o próprio preço nos dois.</small></p>
                {erro && <p style={{ color: 'red' }}>{erro}</p>}
                <p>BDI não desonerado (%)</p>
                <input type="number" step="any" value={bdiNaoDesonerado}
                       onChange={(e) => setBdiNaoDesonerado(e.target.value)} style={{ width: 100 }} autoFocus />
                <p>BDI desonerado (%)</p>
                <input type="number" step="any" value={bdiDesonerado}
                       onChange={(e) => setBdiDesonerado(e.target.value)} style={{ width: 100 }} />
                <div style={{ marginTop: 16 }}>
                  <button type="submit">Comparar</button>{' '}
                  <button type="button" onClick={fecharJanela}>Fechar</button>
                </div>

                {comparativo && (
                  <div className="resultado-comparativo">
                    <p>Base: <b>{comparativo.data_base || 'nenhum item na base'}</b></p>
                    <p>Não desonerado: <b>R$ {formatarNumero(comparativo.total_nao_desonerado)}</b></p>
                    <p>Desonerado: <b>R$ {formatarNumero(comparativo.total_desonerado)}</b></p>
                    <p>
                      {Number(comparativo.diferenca) === 0
                        ? 'Os dois regimes dão o mesmo total.'
                        : <>Mais vantajoso: <b>{Number(comparativo.diferenca) < 0 ? 'desonerado' : 'não desonerado'}</b>
                            {' '}(diferença de R$ {formatarNumero(Math.abs(comparativo.diferenca))})</>}
                    </p>
                    <p><small>
                      {comparativo.itens_comparados} {comparativo.itens_comparados === 1 ? 'item comparado' : 'itens comparados'} pela base.
                      {comparativo.itens_nao_comparados.length > 0 &&
                        ` Com o mesmo preço nos dois: ${comparativo.itens_nao_comparados.join(', ')}.`}
                    </small></p>
                  </div>
                )}
              </form>
            )}

            {janela === 'atualizar' && (
              <>
                <h3 style={{ marginTop: 0 }}>Atualizar preços</h3>
                {erro && <p style={{ color: 'red' }}>{erro}</p>}
                {previa.length === 0 ? (
                  <p>Este orçamento não tem itens com fonte SINAPI, GOINFRA ou PRÓPRIA.</p>
                ) : (
                  <>
                    <p>
                      Regime do orçamento: <b>{regime === 'desonerado' ? 'desonerado' : 'não desonerado'}</b>.
                      Os itens marcados "Será atualizado" recebem o preço e a data-base da base atual.
                      <b> Dica:</b> duplique o orçamento antes (ex.: R01) para guardar os preços antigos.
                    </p>
                    <div className="planilha-area">
                      <table className="planilha">
                        <thead>
                          <tr>
                            <th>Item</th><th>Fonte</th><th>Código</th><th>Descrição</th>
                            <th className="num">Preço atual (R$)</th><th>Data-base</th>
                            <th className="num">Preço novo (R$)</th><th>Data-base nova</th><th>Situação</th>
                          </tr>
                        </thead>
                        <tbody>
                          {previa.map((p) => (
                            <tr key={p.item_id} className={p.situacao === 'Será atualizado' ? 'linha-item aberto' : 'linha-item'}>
                              <td>{p.numero}</td>
                              <td>{p.fonte}</td>
                              <td>{p.codigo}</td>
                              <td>{p.descricao}</td>
                              <td className="num">{formatarNumero(p.preco_atual)}</td>
                              <td>{p.data_base_atual}</td>
                              <td className="num">{p.preco_novo === null ? '—' : formatarNumero(p.preco_novo)}</td>
                              <td>{p.data_base_nova || '—'}</td>
                              <td>{p.situacao}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                <div style={{ marginTop: 16 }}>
                  {(() => {
                    const qtd = previa.filter((p) => p.situacao === 'Será atualizado').length
                    return (
                      <button type="button" onClick={confirmarAtualizacao} disabled={qtd === 0}>
                        {qtd === 0 ? 'Nada a atualizar' : `Atualizar ${qtd} ${qtd === 1 ? 'item' : 'itens'}`}
                      </button>
                    )
                  })()}{' '}
                  <button type="button" onClick={fecharJanela}>Cancelar</button>
                </div>
              </>
            )}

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

                <div className="busca-referencia">
                  <p><b>Buscar no SINAPI, na GOINFRA e nas minhas composições</b> ({regime === 'desonerado' ? 'desonerado' : 'não desonerado'})</p>
                  <input value={termoBusca} onChange={(e) => setTermoBusca(e.target.value)}
                         placeholder="Código (ex.: 94990) ou palavras (ex.: calçada concreto)" style={{ width: '100%' }} />
                  {buscando && <small>Buscando...</small>}
                  {!buscando && termoBusca.trim().length >= 3 && listaBusca.length === 0 && (
                    <small>Nada encontrado. Você pode criar o serviço em "Minhas composições", no topo da tela.</small>
                  )}
                  {gruposBusca.length > 0 && (
                    <ul className="resultados-busca">
                      {gruposBusca.map((g) => (
                        <Fragment key={g.fonte}>
                          <li className="titulo-fonte">
                            {g.fonte === 'PRÓPRIA' ? 'PRÓPRIA — minhas composições' : `${g.fonte} ${g.composicoes[0].data_base}`}
                          </li>
                          {g.composicoes.map((c) => (
                            <li key={c.codigo} onClick={() => escolherComposicao(c)}>
                              <b>{c.codigo}</b> — {c.descricao} ({c.unidade}) —{' '}
                              {precoDoRegime(c) === null ? 'sem preço' : 'R$ ' + formatarNumero(precoDoRegime(c))}
                            </li>
                          ))}
                        </Fragment>
                      ))}
                    </ul>
                  )}
                </div>

                <p>Fonte</p>
                <input name="fonte" value={novoItem.fonte} onChange={alterarCampoItem} placeholder="Ex.: SINAPI" />

                <p>Data-base (MM/AAAA)</p>
                <input name="data_base" value={novoItem.data_base} onChange={alterarCampoItem} placeholder="Ex.: 10/2026" />

                <p>Código (opcional)</p>
                <input name="codigo" value={novoItem.codigo} onChange={alterarCampoItem} placeholder="Ex.: 94990" />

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