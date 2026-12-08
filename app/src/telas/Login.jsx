import { useState } from 'react'
import { supabase } from '../supabase'

function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [entrando, setEntrando] = useState(false)

  async function entrar(evento) {
    evento.preventDefault()
    setErro('')
    setEntrando(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    setEntrando(false)
    if (error) {
      console.log('Erro do Supabase:', error.message)
      setErro('E-mail ou senha inválidos')
    }
  }

  return (
    <div style={{ maxWidth: 360, margin: '80px auto', fontFamily: 'Arial' }}>
      <h1>Orçamento de Obras</h1>
      <form onSubmit={entrar}>
        <p>E-mail</p>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
               required style={{ width: '100%', padding: 8 }} />
        <p>Senha</p>
        <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)}
               required style={{ width: '100%', padding: 8 }} />
        <button type="submit" disabled={entrando} style={{ marginTop: 20, padding: '10px 20px' }}>
          {entrando ? 'Entrando...' : 'Entrar'}
        </button>
        {erro && <p style={{ color: 'red' }}>{erro}</p>}
      </form>
    </div>
  )
}

export default Login