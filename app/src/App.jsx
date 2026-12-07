import { useEffect, useState } from 'react'
import { supabase } from './supabase'

function App() {
  const [mensagem, setMensagem] = useState('Testando conexão...')

  useEffect(() => {
    async function testar() {
      const { data, error } = await supabase.from('obras').select('*')
      if (error) {
        setMensagem('Conectou. Resposta do banco: ' + error.message)
      } else {
        setMensagem('Conectou. Obras visíveis sem login: ' + data.length)
      }
    }
    testar()
  }, [])

  return (
    <div style={{ padding: 40, fontFamily: 'Arial' }}>
      <h1>Teste de conexão (T07)</h1>
      <p>{mensagem}</p>
    </div>
  )
}

export default App