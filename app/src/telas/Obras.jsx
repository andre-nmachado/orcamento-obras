import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

function Obras({ aoAbrir }) {
  const [obras, setObras] = useState([])
  const [nome, setNome] = useState('')
  const [endereco, setEndereco] = useState('')
  const [erro, setErro] = useState('')
  const [versao, setVersao] = useState(0)

  const [editandoId, setEditandoId] = useState(null)
  const [editNome, setEditNome] = useState('')
  const [editEndereco, setEditEndereco] = useState('')

  useEffect(() => {
    async function carregar() {
      const { data, error } = await supabase
        .from('obras').select('id, nome, endereco').order('criado_em')
      if (error) setErro('Erro ao carregar obras: ' + error.message)
      else setObras(data)
    }
    carregar()
  }, [versao])

  async function cadastrar(evento) {
    evento.preventDefault()
    setErro('')
    if (nome.trim() === '') { setErro('Informe o nome da obra'); return }
    if (endereco.trim() === '') { setErro('Informe o endereço da obra'); return }

    const { error } = await supabase
      .from('obras').insert({ nome: nome.trim(), endereco: endereco.trim() })
    if (error) { setErro('Erro ao cadastrar: ' + error.message); return }

    setNome('')
    setEndereco('')
    setVersao(versao + 1)
  }

  function iniciarEdicao(obra) {
    setErro('')
    setEditandoId(obra.id)
    setEditNome(obra.nome)
    setEditEndereco(obra.endereco)
  }

  async function salvarEdicao() {
    setErro('')
    if (editNome.trim() === '') { setErro('Informe o nome da obra'); return }
    if (editEndereco.trim() === '') { setErro('Informe o endereço da obra'); return }

    const { error } = await supabase
      .from('obras')
      .update({ nome: editNome.trim(), endereco: editEndereco.trim() })
      .eq('id', editandoId)
    if (error) { setErro('Erro ao salvar: ' + error.message); return }

    setEditandoId(null)
    setVersao(versao + 1)
  }

  // T34: excluir obra vazia (o banco recusa se tiver orçamentos)
  async function excluir(obra) {
    setErro('')
    if (!window.confirm(`Excluir a obra ${obra.nome}? Só é possível excluir obras sem orçamentos.`)) return
    const { error, count } = await supabase
      .from('obras').delete({ count: 'exact' }).eq('id', obra.id)
    if (error) {
      if (error.code === '23503') setErro('Não é possível excluir: a obra tem orçamentos')
      else setErro('Erro ao excluir: ' + error.message)
      return
    }
    if (count === 0) { setErro('Obra não encontrada'); return }
    setVersao(versao + 1)
  }

  return (
    <div>
      <h1>Minhas obras</h1>
      {erro && <p style={{ color: 'red' }}>{erro}</p>}

      {obras.length === 0 ? <p>Nenhuma obra cadastrada</p> : (
        <table border="1" cellPadding="8" style={{ borderCollapse: 'collapse' }}>
          <thead><tr><th>Nome</th><th>Endereço</th><th></th></tr></thead>
          <tbody>
            {obras.map((obra) => editandoId === obra.id ? (
              <tr key={obra.id}>
                <td><input value={editNome} onChange={(e) => setEditNome(e.target.value)} /></td>
                <td><input value={editEndereco} onChange={(e) => setEditEndereco(e.target.value)} /></td>
                <td>
                  <button onClick={salvarEdicao}>Salvar</button>{' '}
                  <button onClick={() => { setEditandoId(null); setErro('') }}>Cancelar</button>
                </td>
              </tr>
            ) : (
              <tr key={obra.id}>
                <td>{obra.nome}</td>
                <td>{obra.endereco}</td>
                <td>
                  <button onClick={() => iniciarEdicao(obra)}>Editar</button>{' '}
                  <button onClick={() => aoAbrir(obra)}>Abrir</button>{' '}
                  <button onClick={() => excluir(obra)}>Excluir</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Nova obra</h2>
      <form onSubmit={cadastrar}>
        <p>Nome</p>
        <input value={nome} onChange={(e) => setNome(e.target.value)} style={{ width: 300, padding: 6 }} />
        <p>Endereço</p>
        <input value={endereco} onChange={(e) => setEndereco(e.target.value)} style={{ width: 300, padding: 6 }} />
        <br />
        <button type="submit" style={{ marginTop: 15, padding: '8px 16px' }}>Cadastrar obra</button>
      </form>
    </div>
  )
}

export default Obras