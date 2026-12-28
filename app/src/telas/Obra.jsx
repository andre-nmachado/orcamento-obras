import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { formatarMoeda } from '../formatar'

function Obra({ obra, aoVoltar, aoAbrirOrcamento }) {
  const [orcamentos, setOrcamentos] = useState([])
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState('')
  const [versao, setVersao] = useState(0)

  const [editandoId, setEditandoId] = useState(null)
  const [editNome, setEditNome] = useState('')

  // T26: duplicar orçamento
  const [duplicandoId, setDuplicandoId] = useState(null)
  const [nomeCopia, setNomeCopia] = useState('')

  useEffect(() => {
    async function carregar() {
      const { data, error } = await supabase
        .from('orcamentos_calculados')
        .select('id, nome, total')
        .eq('obra_id', obra.id)
        .order('criado_em')
      if (error) setErro('Erro ao carregar orçamentos: ' + error.message)
      else setOrcamentos(data)
    }
    carregar()
  }, [obra.id, versao])

  async function criar(evento) {
    evento.preventDefault()
    setErro('')
    if (nome.trim() === '') { setErro('Informe o nome do orçamento'); return }

    const { error } = await supabase
      .from('orcamentos').insert({ obra_id: obra.id, nome: nome.trim() })
    if (error) { setErro('Erro ao criar: ' + error.message); return }

    setNome('')
    setVersao(versao + 1)
  }

  function iniciarEdicao(orc) {
    setErro('')
    setDuplicandoId(null)
    setEditandoId(orc.id)
    setEditNome(orc.nome)
  }

  function cancelarEdicao() {
    setEditandoId(null)
    setErro('')
  }

  async function salvarEdicao() {
    setErro('')
    if (editNome.trim() === '') { setErro('Informe o nome do orçamento'); return }

    const { error } = await supabase
      .from('orcamentos')
      .update({ nome: editNome.trim() })
      .eq('id', editandoId)
    if (error) { setErro('Erro ao salvar: ' + error.message); return }

    setEditandoId(null)
    setVersao(versao + 1)
  }

  function iniciarDuplicacao(orc) {
    setErro('')
    setEditandoId(null)
    setDuplicandoId(orc.id)
    setNomeCopia('')
  }

  function cancelarDuplicacao() {
    setDuplicandoId(null)
    setErro('')
  }

  async function duplicar() {
    setErro('')
    if (nomeCopia.trim() === '') { setErro('Informe o nome do orçamento'); return }

    const { error } = await supabase.rpc('duplicar_orcamento', {
      p_orcamento_id: duplicandoId,
      p_nome: nomeCopia.trim(),
    })
    if (error) { setErro('Erro ao duplicar: ' + error.message); return }

    setDuplicandoId(null)
    setVersao(versao + 1)
  }

  // T34: excluir orçamento vazio (o banco recusa se tiver etapas)
  async function excluir(orc) {
    setErro('')
    if (!window.confirm(`Excluir o orçamento ${orc.nome}? Só é possível excluir orçamentos sem etapas.`)) return
    const { error, count } = await supabase
      .from('orcamentos').delete({ count: 'exact' }).eq('id', orc.id)
    if (error) {
      if (error.code === '23503') setErro('Não é possível excluir: o orçamento tem etapas')
      else setErro('Erro ao excluir: ' + error.message)
      return
    }
    if (count === 0) { setErro('Orçamento não encontrado'); return }
    setVersao(versao + 1)
  }

  return (
    <div>
      <button onClick={aoVoltar}>← Voltar para minhas obras</button>
      <h1>{obra.nome}</h1>
      <p>{obra.endereco}</p>
      {erro && <p style={{ color: 'red' }}>{erro}</p>}

      <h2>Orçamentos</h2>
      {orcamentos.length === 0 ? <p>Nenhum orçamento cadastrado</p> : (
        <table border="1" cellPadding="8" style={{ borderCollapse: 'collapse' }}>
          <thead><tr><th>Orçamento</th><th>Total c/ BDI</th><th></th></tr></thead>
          <tbody>
            {orcamentos.map((orc) => editandoId === orc.id ? (
              <tr key={orc.id}>
                <td><input value={editNome} onChange={(e) => setEditNome(e.target.value)} /></td>
                <td style={{ textAlign: 'right' }}>{formatarMoeda(orc.total)}</td>
                <td>
                  <button onClick={salvarEdicao}>Salvar</button>{' '}
                  <button onClick={cancelarEdicao}>Cancelar</button>
                </td>
              </tr>
            ) : duplicandoId === orc.id ? (
              <tr key={orc.id}>
                <td>
                  Copiar <b>{orc.nome}</b> como:{' '}
                  <input value={nomeCopia} onChange={(e) => setNomeCopia(e.target.value)}
                         placeholder="Ex.: R01" autoFocus />
                </td>
                <td style={{ textAlign: 'right' }}>{formatarMoeda(orc.total)}</td>
                <td>
                  <button onClick={duplicar}>Duplicar</button>{' '}
                  <button onClick={cancelarDuplicacao}>Cancelar</button>
                </td>
              </tr>
            ) : (
              <tr key={orc.id}>
                <td>{orc.nome}</td>
                <td style={{ textAlign: 'right' }}>{formatarMoeda(orc.total)}</td>
                <td>
                  <button onClick={() => iniciarEdicao(orc)}>Editar</button>{' '}
                  <button onClick={() => iniciarDuplicacao(orc)}>Duplicar</button>{' '}
                  <button onClick={() => aoAbrirOrcamento(orc)}>Abrir</button>{' '}
                  <button onClick={() => excluir(orc)}>Excluir</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form onSubmit={criar} style={{ marginTop: 20 }}>
        <p>Nome do novo orçamento</p>
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: R00" />{' '}
        <button type="submit">Criar orçamento</button>
      </form>
    </div>
  )
}

export default Obra