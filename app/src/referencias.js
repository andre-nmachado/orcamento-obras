// T37: resumo das referências de preço usadas no orçamento (RN-34)
// Ex.: "GOINFRA 09/2026 · SINAPI 10/2026 e 11/2026"
// Agrupa por fonte (sem diferenciar maiúsculas) e lista as datas-base de cada uma, da mais antiga para a mais nova.

function chaveData(dataBase) {
  const [mes, ano] = dataBase.split('/')
  return ano + mes
}

export function resumirReferencias(itens) {
  const fontes = new Map()
  for (const item of itens) {
    const chave = item.fonte.trim().toUpperCase()
    if (!fontes.has(chave)) fontes.set(chave, { nome: item.fonte.trim(), datas: new Set() })
    fontes.get(chave).datas.add(item.data_base)
  }
  return [...fontes.values()]
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map((f) => {
      const datas = [...f.datas].sort((a, b) => chaveData(a).localeCompare(chaveData(b)))
      const texto = datas.length === 1
        ? datas[0]
        : datas.slice(0, -1).join(', ') + ' e ' + datas[datas.length - 1]
      return `${f.nome} ${texto}`
    })
    .join(' · ')
}