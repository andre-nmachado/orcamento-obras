import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

function Obras() {
  const [obras, setObras] = useState([])
  const [nome, setNome] = useState('')
  const [endereco, setEndereco] = useState('')
  const [erro, setErro] = useState('')
  const [versao, setVersao] = useState(0)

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

  return (
    <div>
      <h1>Minhas obras</h1>

      {obras.length === 0 ? <p>Nenhuma obra cadastrada</p> : (
        <table border="1" cellPadding="8" style={{ borderCollapse: 'collapse' }}>
          <thead><tr><th>Nome</th><th>Endereço</th></tr></thead>
          <tbody>
            {obras.map((obra) => (
              <tr key={obra.id}><td>{obra.nome}</td><td>{obra.endereco}</td></tr>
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
        {erro && <p style={{ color: 'red' }}>{erro}</p>}
      </form>
    </div>
  )
}

export default Obras