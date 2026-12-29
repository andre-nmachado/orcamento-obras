// T44: montar uma composição própria — CPU (RN-37 a RN-39 e RN-41)
import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { formatarNumero, formatarQuantidade } from '../formatar'

const fundoJanela = {
  position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.4)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10,
}
const caixaJanela = {
  background: 'white', padding: 24, borderRadius: 8,
  maxWidth: '94vw', maxHeight: '90vh', overflowY: 'auto',
}
const FORMATO_DATA_BASE = /^(0[1-9]|1[0-2])\/[0-9]{4}$/

const GRUPOS = [
  { id: 'EQUIPAMENTO', nome: 'Equipamentos' },
  { id: 'MAO DE OBRA', nome: 'Mão de obra' },
  { id: 'MATERIAL', nome: 'Materiais' },
  { id: 'SERVICO', nome: 'Serviços' },
]

const ITEM_VAZIO = {
  origem: 'DIGITADO', fonte: '', codigo: '', descricao: '', unidade: '',
  coeficiente: '', preco_nao_desonerado: '', preco_desonerado: '', data_base: '',
}

function casasDecimais(texto) {
  return texto.includes('.') ? texto.split('.')[1].length : 0
}

function validarPreco(texto, nome) {
  if (texto === '') return `Informe o preço ${nome}`
  if (Number(texto) <= 0) return `O preço ${nome} deve ser maior que zero`
  if (casasDecimais(texto) > 2) return `O preço ${nome} deve ter no máximo 2 casas decimais`
  return ''
}

function validarItem(item) {
  if (item.fonte.trim() === '') return 'Informe a fonte do item'
  if (item.descricao.trim() === '') return 'Informe a descrição do item'
  if (item.unidade.trim() === '') return 'Informe a unidade do item'
  if (item.coeficiente === '') return 'Informe o coeficiente do item'
  if (Number(item.coeficiente) <= 0) return 'O coeficiente deve ser maior que zero'
  if (!FORMATO_DATA_BASE.test(item.data_base.trim())) return 'Informe a data-base no formato MM/AAAA (ex.: 10/2026)'
  return validarPreco(item.preco_nao_desonerado, 'não desonerado')
    || validarPreco(item.preco_desonerado, 'desonerado')
}

function mostrarPreco(valor) {
  return valor === null ? 'sem preço' : formatarNumero(valor)
}

function textoNumero(valor) {
  return valor === null ? '' : String(valor)
}

// Código: qualquer quantidade de números (há insumos do SINAPI com 2 dígitos). Palavras: a partir de 3 letras
function termoValido(termo) {
  return /^[0-9]+$/.test(termo) || termo.length >= 3
}

function Composicao({ composicaoId, aoVoltar }) {
  const [cpu, setCpu] = useState(null)
  const [itens, setItens] = useState([])
  const [subtotais, setSubtotais] = useState([])
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [versao, setVersao] = useState(0)

  const [editandoDados, setEditandoDados] = useState(false)
  const [dados, setDados] = useState({ codigo: '', descricao: '', unidade: '' })

  const [janela, setJanela] = useState(null) // 'item', 'atualizar' ou null
  const [grupo, setGrupo] = useState('MATERIAL')
  const [novoItem, setNovoItem] = useState(ITEM_VAZIO)
  const [editandoItemId, setEditandoItemId] = useState(null)
  const [itemAbertoId, setItemAbertoId] = useState(null)
  const [previa, setPrevia] = useState([])

  const [termo, setTermo] = useState('')
  const [resultados, setResultados] = useState([])
  const [buscando, setBuscando] = useState(false)

  useEffect(() => {
    async function carregar() {
      const [resCpu, resItens, resGrupos] = await Promise.all([
        supabase.from('composicoes_proprias_calculadas')
          .select('id, codigo, descricao, unidade, qtd_itens, itens_sem_preco, custo_nao_desonerado, custo_desonerado, data_base')
          .eq('id', composicaoId).single(),
        supabase.from('composicoes_proprias_itens_calculados')
          .select('id, grupo, origem, fonte, codigo, descricao, unidade, coeficiente, preco_nao_desonerado, preco_desonerado, data_base, total_nao_desonerado, total_desonerado')
          .eq('composicao_id', composicaoId)
          .order('criado_em').order('id'),
        supabase.from('composicoes_proprias_grupos')
          .select('grupo, subtotal_nao_desonerado, subtotal_desonerado')
          .eq('composicao_id', composicaoId),
      ])
      const falha = resCpu.error || resItens.error || resGrupos.error
      if (falha) { setErro('Erro ao carregar a composição: ' + falha.message); return }
      setCpu(resCpu.data)
      setItens(resItens.data)
      setSubtotais(resGrupos.data)
    }
    carregar()
  }, [composicaoId, versao])

  // Busca: espera 300 ms sem digitar e ignora a resposta se o termo já mudou
  useEffect(() => {
    const limpo = termo.trim()
    if (!termoValido(limpo)) return
    let cancelada = false
    const espera = setTimeout(async () => {
      setBuscando(true)
      const { data, error } = await supabase.rpc('buscar_para_cpu', { p_termo: limpo, p_grupo: grupo })
      if (cancelada) return
      setBuscando(false)
      if (error) { setErro('Erro na busca: ' + error.message); return }
      setResultados(data)
    }, 300)
    return () => { cancelada = true; clearTimeout(espera) }
  }, [termo, grupo])

  // ---------- Dados da composição ----------
  function iniciarEdicaoDados() {
    setErro(''); setAviso('')
    setDados({ codigo: cpu.codigo, descricao: cpu.descricao, unidade: cpu.unidade })
    setEditandoDados(true)
  }

  async function salvarDados(evento) {
    evento.preventDefault()
    setErro('')
    if (dados.codigo.trim() === '') { setErro('Informe o código da composição'); return }
    if (dados.descricao.trim() === '') { setErro('Informe a descrição da composição'); return }
    if (dados.unidade.trim() === '') { setErro('Informe a unidade da composição'); return }
    const { error } = await supabase.from('composicoes_proprias').update({
      codigo: dados.codigo.trim(), descricao: dados.descricao.trim(), unidade: dados.unidade.trim(),
    }).eq('id', composicaoId)
    if (error) {
      if (error.code === '23505') setErro(`Já existe uma composição com o código ${dados.codigo.trim()}`)
      else setErro('Erro ao salvar: ' + error.message)
      return
    }
    setEditandoDados(false)
    setVersao(versao + 1)
  }

  // ---------- Janela ----------
  function fecharJanela() {
    setJanela(null)
    setErro('')
    setTermo('')
    setResultados([])
    setBuscando(false)
    setNovoItem(ITEM_VAZIO)
    setEditandoItemId(null)
    setPrevia([])
  }

  function abrirNovoItem(grupoId) {
    setErro(''); setAviso('')
    setGrupo(grupoId)
    setJanela('item')
  }

  function abrirEdicaoItem(item) {
    setErro(''); setAviso('')
    setGrupo(item.grupo)
    setEditandoItemId(item.id)
    setNovoItem({
      origem: item.origem,
      fonte: item.fonte,
      codigo: item.codigo || '',
      descricao: item.descricao,
      unidade: item.unidade,
      coeficiente: String(item.coeficiente),
      preco_nao_desonerado: textoNumero(item.preco_nao_desonerado),
      preco_desonerado: textoNumero(item.preco_desonerado),
      data_base: item.data_base,
    })
    setJanela('item')
  }

  // ---------- Itens ----------
  function alterarCampo(e) {
    const { name, value } = e.target
    const alterado = { ...novoItem, [name]: value }
    // Mudou a fonte ou o código: deixa de ser o item escolhido na base
    if (name === 'fonte' || name === 'codigo') alterado.origem = 'DIGITADO'
    // Item digitado: o preço desonerado acompanha o não desonerado enquanto forem iguais (RN-38)
    if (name === 'preco_nao_desonerado' && alterado.origem === 'DIGITADO'
        && novoItem.preco_desonerado === novoItem.preco_nao_desonerado) {
      alterado.preco_desonerado = value
    }
    setNovoItem(alterado)
  }

  function escolher(r) {
    setNovoItem({
      ...novoItem,
      origem: r.origem,
      fonte: r.fonte,
      codigo: r.codigo,
      descricao: r.descricao,
      unidade: r.unidade,
      preco_nao_desonerado: textoNumero(r.preco_nao_desonerado),
      preco_desonerado: textoNumero(r.preco_desonerado),
      data_base: r.data_base,
    })
    setTermo('')
    setResultados([])
  }

  async function salvarItem(evento) {
    evento.preventDefault()
    setErro('')
    const problema = validarItem(novoItem)
    if (problema) { setErro(problema); return }
    const registro = {
      composicao_id: composicaoId,
      grupo,
      origem: novoItem.origem,
      fonte: novoItem.fonte.trim(),
      codigo: novoItem.codigo.trim() || null,
      descricao: novoItem.descricao.trim(),
      unidade: novoItem.unidade.trim(),
      coeficiente: novoItem.coeficiente,
      preco_nao_desonerado: novoItem.preco_nao_desonerado,
      preco_desonerado: novoItem.preco_desonerado,
      data_base: novoItem.data_base.trim(),
    }
    const { error } = editandoItemId
      ? await supabase.from('composicoes_proprias_itens').update(registro).eq('id', editandoItemId)
      : await supabase.from('composicoes_proprias_itens').insert(registro)
    if (error) { setErro('Erro ao salvar item: ' + error.message); return }
    fecharJanela()
    setVersao(versao + 1)
  }

  async function excluirItem(item) {
    setErro('')
    if (!window.confirm(`Excluir o item ${item.descricao}?`)) return
    const { error } = await supabase.from('composicoes_proprias_itens').delete().eq('id', item.id)
    if (error) { setErro('Erro ao excluir item: ' + error.message); return }
    setItemAbertoId(null)
    setVersao(versao + 1)
  }

  // ---------- Atualizar preços (RN-41) ----------
  async function abrirAtualizacao() {
    setErro(''); setAviso('')
    const { data, error } = await supabase.rpc('previa_atualizacao_cpu', { p_composicao_id: composicaoId })
    if (error) { setErro('Erro ao preparar a atualização: ' + error.message); return }
    setPrevia(data)
    setJanela('atualizar')
  }

  async function confirmarAtualizacao() {
    setErro('')
    const { data, error } = await supabase.rpc('atualizar_precos_cpu', { p_composicao_id: composicaoId })
    if (error) { setErro('Erro ao atualizar os preços: ' + error.message); return }
    fecharJanela()
    setAviso(`${data} ${data === 1 ? 'item atualizado' : 'itens atualizados'} para a base atual.`)
    setVersao(versao + 1)
  }

  if (!cpu) {
    return (
      <div>
        <button onClick={aoVoltar}>← Voltar para as composições</button>
        {erro ? <p style={{ color: 'red' }}>{erro}</p> : <p>Carregando...</p>}
      </div>
    )
  }

  // Separa os resultados em blocos: mesma origem e mesma fonte, na ordem que o banco mandou
  const blocos = []
  for (const r of termoValido(termo.trim()) ? resultados : []) {
    const chave = r.origem + r.fonte
    let bloco = blocos.find((b) => b.chave === chave)
    if (!bloco) {
      const tipo = r.origem === 'INSUMO' ? 'insumos' : 'composições'
      bloco = { chave, titulo: `${r.fonte} ${r.data_base} — ${tipo}`, linhas: [] }
      blocos.push(bloco)
    }
    bloco.linhas.push(r)
  }
  const qtdAtualizar = previa.filter((p) => p.situacao === 'Será atualizado').length
  const nomeGrupo = GRUPOS.find((g) => g.id === grupo).nome

  return (
    <div>
      <button onClick={aoVoltar}>← Voltar para as composições</button>

      {editandoDados ? (
        <form onSubmit={salvarDados}>
          <p>Código</p>
          <input value={dados.codigo} onChange={(e) => setDados({ ...dados, codigo: e.target.value })} style={{ width: 160 }} />
          <p>Descrição</p>
          <input value={dados.descricao} onChange={(e) => setDados({ ...dados, descricao: e.target.value })}
                 style={{ width: '100%', maxWidth: 700 }} />
          <p>Unidade</p>
          <input value={dados.unidade} onChange={(e) => setDados({ ...dados, unidade: e.target.value })} style={{ width: 160 }} />
          <div style={{ marginTop: 12 }}>
            <button type="submit">Salvar</button>{' '}
            <button type="button" onClick={() => { setEditandoDados(false); setErro('') }}>Cancelar</button>
          </div>
        </form>
      ) : (
        <>
          <h1>{cpu.codigo}</h1>
          <p>{cpu.descricao} · <b>Unidade:</b> {cpu.unidade}{' '}
            <button onClick={iniciarEdicaoDados}>Editar dados</button></p>
        </>
      )}

      {cpu.itens_sem_preco > 0 && (
        <p style={{ color: '#b26a00' }}>
          {cpu.itens_sem_preco === 1 ? 'Há 1 item sem preço' : `Há ${cpu.itens_sem_preco} itens sem preço`}: preencha
          para calcular o custo e poder usar a composição.
        </p>
      )}
      {erro && !janela && <p style={{ color: 'red' }}>{erro}</p>}
      {aviso && !janela && <p className="aviso">{aviso}</p>}

      <div className="planilha-area">
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
          <button onClick={abrirAtualizacao} disabled={itens.length === 0}>Atualizar preços</button>
        </div>
        <table className="planilha">
          <thead>
            <tr>
              <th>Código</th><th>Fonte</th><th>Descrição</th><th>Unid.</th>
              <th className="num">Coef.</th>
              <th className="num">Preço não deson. (R$)</th>
              <th className="num">Preço deson. (R$)</th>
              <th className="num">Total não deson. (R$)</th>
              <th className="num">Total deson. (R$)</th>
            </tr>
          </thead>
          <tbody>
            {GRUPOS.map((g) => {
              const doGrupo = itens.filter((i) => i.grupo === g.id)
              const sub = subtotais.find((s) => s.grupo === g.id)
              return (
                <Fragment key={g.id}>
                  <tr className="linha-etapa">
                    <td colSpan={7}>
                      {g.nome.toUpperCase()}{' '}
                      <button onClick={() => abrirNovoItem(g.id)} aria-label={`Adicionar em ${g.nome}`}>+ Adicionar</button>
                    </td>
                    <td className="num">{formatarNumero(sub ? sub.subtotal_nao_desonerado : 0)}</td>
                    <td className="num">{formatarNumero(sub ? sub.subtotal_desonerado : 0)}</td>
                  </tr>
                  {doGrupo.map((item) => (
                    <Fragment key={item.id}>
                      <tr onClick={() => setItemAbertoId(itemAbertoId === item.id ? null : item.id)}
                          className={itemAbertoId === item.id ? 'linha-item aberto' : 'linha-item'}>
                        <td>{item.codigo}</td>
                        <td>{item.fonte}</td>
                        <td>{item.descricao}</td>
                        <td>{item.unidade}</td>
                        <td className="num">{formatarQuantidade(item.coeficiente)}</td>
                        <td className="num">{mostrarPreco(item.preco_nao_desonerado)}</td>
                        <td className="num">{mostrarPreco(item.preco_desonerado)}</td>
                        <td className="num">{item.total_nao_desonerado === null ? '—' : formatarNumero(item.total_nao_desonerado)}</td>
                        <td className="num">{item.total_desonerado === null ? '—' : formatarNumero(item.total_desonerado)}</td>
                      </tr>
                      {itemAbertoId === item.id && (
                        <tr className="linha-detalhe">
                          <td colSpan={9}>
                            <b>Data-base:</b> {item.data_base} · <b>Origem:</b>{' '}
                            {item.origem === 'INSUMO' ? 'insumo da base' : item.origem === 'COMPOSICAO' ? 'composição da base' : 'digitado'}
                            <div style={{ marginTop: 8 }}>
                              <button onClick={() => abrirEdicaoItem(item)}>Editar</button>{' '}
                              <button onClick={() => excluirItem(item)}>Excluir</button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </Fragment>
              )
            })}
            <tr className="linha-total">
              <td colSpan={7} style={{ textAlign: 'right' }}>CUSTO UNITÁRIO, SEM BDI (R$/{cpu.unidade})</td>
              <td className="num">{cpu.custo_nao_desonerado === null ? '—' : formatarNumero(cpu.custo_nao_desonerado)}</td>
              <td className="num">{cpu.custo_desonerado === null ? '—' : formatarNumero(cpu.custo_desonerado)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {janela && (
        <div style={fundoJanela}>
          <div style={{ ...caixaJanela, width: janela === 'item' ? 640 : 1000 }}>
            {janela === 'item' && (
              <form onSubmit={salvarItem}>
                <h3 style={{ marginTop: 0 }}>{editandoItemId ? 'Editando item' : 'Novo item'} — {nomeGrupo}</h3>
                {erro && <p style={{ color: 'red' }}>{erro}</p>}

                <p>Grupo</p>
                <select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
                  {GRUPOS.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
                </select>

                <div className="busca-referencia" style={{ marginTop: 12 }}>
                  <p><b>Buscar insumos e composições</b> (SINAPI e GOINFRA)</p>
                  <input value={termo} onChange={(e) => setTermo(e.target.value)} autoFocus={!editandoItemId}
                         placeholder="Código (ex.: 88309) ou palavras (ex.: pedreiro)" style={{ width: '100%' }} />
                  {buscando && <small>Buscando...</small>}
                  {!buscando && termoValido(termo.trim()) && blocos.length === 0 && (
                    <small>Nada encontrado. Se for de outra fonte, preencha os campos abaixo.</small>
                  )}
                  {blocos.length > 0 && (
                    <ul className="resultados-busca">
                      {blocos.map((b) => (
                        <Fragment key={b.chave}>
                          <li className="titulo-fonte">{b.titulo}</li>
                          {b.linhas.map((r) => (
                            <li key={r.codigo} onClick={() => escolher(r)}>
                              {r.origem === 'INSUMO' && <span className="marca-insumo">insumo</span>}
                              <b>{r.codigo}</b> — {r.descricao} ({r.unidade}) —{' '}
                              {r.preco_nao_desonerado === null
                                ? 'sem preço'
                                : `R$ ${formatarNumero(r.preco_nao_desonerado)} (deson. ${formatarNumero(r.preco_desonerado)})`}
                            </li>
                          ))}
                        </Fragment>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="campos-lado-a-lado">
                  <label>Fonte
                    <input name="fonte" value={novoItem.fonte} onChange={alterarCampo} placeholder="Ex.: ORSE, Cotação" /></label>
                  <label>Código (opcional)
                    <input name="codigo" value={novoItem.codigo} onChange={alterarCampo} /></label>
                  <label>Data-base (MM/AAAA)
                    <input name="data_base" value={novoItem.data_base} onChange={alterarCampo} placeholder="Ex.: 10/2026" /></label>
                </div>
                <label className="campo-largo">Descrição
                  <input name="descricao" value={novoItem.descricao} onChange={alterarCampo} /></label>
                <div className="campos-lado-a-lado">
                  <label>Unidade
                    <input name="unidade" value={novoItem.unidade} onChange={alterarCampo} placeholder="Ex.: H" /></label>
                  <label>Coeficiente
                    <input name="coeficiente" type="number" step="any" value={novoItem.coeficiente} onChange={alterarCampo} /></label>
                </div>
                <div className="campos-lado-a-lado">
                  <label>Preço não desonerado (R$)
                    <input name="preco_nao_desonerado" type="number" step="any" value={novoItem.preco_nao_desonerado} onChange={alterarCampo} /></label>
                  <label>Preço desonerado (R$)
                    <input name="preco_desonerado" type="number" step="any" value={novoItem.preco_desonerado} onChange={alterarCampo} /></label>
                </div>

                <div style={{ marginTop: 16 }}>
                  <button type="submit">{editandoItemId ? 'Salvar alterações' : 'Adicionar item'}</button>{' '}
                  <button type="button" onClick={fecharJanela}>Cancelar</button>
                </div>
              </form>
            )}

            {janela === 'atualizar' && (
              <>
                <h3 style={{ marginTop: 0 }}>Atualizar preços</h3>
                {erro && <p style={{ color: 'red' }}>{erro}</p>}
                <p>Só os itens escolhidos na busca são atualizados. Os digitados não mudam, e os orçamentos também não.</p>
                {previa.length > 0 && (
                  <div className="planilha-area">
                    <table className="planilha" style={{ minWidth: 0 }}>
                      <thead>
                        <tr>
                          <th>Código</th><th>Descrição</th>
                          <th className="num">Atual (não deson. / deson.)</th><th>Referência atual</th>
                          <th className="num">Novo (não deson. / deson.)</th><th>Referência nova</th><th>Situação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {previa.map((p) => (
                          <tr key={p.item_id} className={p.situacao === 'Será atualizado' ? 'linha-item aberto' : ''}>
                            <td>{p.codigo}</td>
                            <td>{p.descricao}</td>
                            <td className="num">{mostrarPreco(p.preco_nd_atual)} / {mostrarPreco(p.preco_d_atual)}</td>
                            <td>{p.fonte_atual} {p.data_base_atual}</td>
                            <td className="num">{p.preco_nd_novo === null ? '—' : `${mostrarPreco(p.preco_nd_novo)} / ${mostrarPreco(p.preco_d_novo)}`}</td>
                            <td>{p.fonte_nova ? `${p.fonte_nova} ${p.data_base_nova}` : '—'}</td>
                            <td>{p.situacao}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div style={{ marginTop: 16 }}>
                  <button type="button" onClick={confirmarAtualizacao} disabled={qtdAtualizar === 0}>
                    {qtdAtualizar === 0 ? 'Nada a atualizar' : `Atualizar ${qtdAtualizar} ${qtdAtualizar === 1 ? 'item' : 'itens'}`}
                  </button>{' '}
                  <button type="button" onClick={fecharJanela}>Cancelar</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default Composicao
