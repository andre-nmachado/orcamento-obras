// T27: exportar o orçamento para Excel (RN-23)
// A planilha sai com FÓRMULAS (ARRED/ROUND), para o Excel refazer as contas sozinho:
//   preço c/ BDI = ROUND(preço × (1 + BDI); 2)      total = ROUND(quant. × preço c/ BDI; 2)
// Os valores calculados pelo banco vão junto como resultado inicial das fórmulas.

const COLUNAS = [
  { titulo: 'Item', largura: 8 },
  { titulo: 'Fonte', largura: 12 },
  { titulo: 'Código', largura: 11 },
  { titulo: 'Descrição', largura: 50 },
  { titulo: 'Unid.', largura: 8 },
  { titulo: 'Quant.', largura: 13 },
  { titulo: 'Preço unit. (R$)', largura: 13 },
  { titulo: 'Preço unit. c/ BDI (R$)', largura: 13 },
  { titulo: 'Total c/ BDI (R$)', largura: 15 },
]
const AZUL = 'FF1F4E79'
const AZUL_CLARO = 'FFE8F0F8'
const MOEDA = '#,##0.00'
const QUANTIDADE = '#,##0.00######'
const borda = { style: 'thin', color: { argb: 'FFD5DBE1' } }
const BORDAS = { top: borda, left: borda, bottom: borda, right: borda }

export function nomeDoArquivo(orcamento, obra) {
  const limpo = `${obra.nome} - ${orcamento.nome}`.replace(/[\\/:*?"<>|]/g, '-').trim()
  return `${limpo}.xlsx`
}

export async function gerarPlanilha({ orcamento, obra, bdi, etapas, itens, total, referencias, regimeTexto }) {
  const { default: ExcelJS } = await import('exceljs')
  const livro = new ExcelJS.Workbook()
  const aba = livro.addWorksheet('Orçamento', { views: [{ state: 'frozen', ySplit: 5 }] })
  aba.columns = COLUNAS.map((c) => ({ width: c.largura }))

  aba.getCell('A1').value = `Orçamento: ${orcamento.nome}`
  aba.getCell('A1').font = { bold: true, size: 14, color: { argb: AZUL } }
  aba.getCell('A2').value = `Obra: ${obra.nome} — ${obra.endereco}`
  aba.getCell('A3').value = 'BDI:'
  aba.getCell('A3').font = { bold: true }
  aba.getCell('B3').value = Number(bdi) / 100
  aba.getCell('B3').numFmt = '0.00%'
  if (regimeTexto) aba.getCell('C3').value = `Regime: ${regimeTexto}`
  if (referencias) aba.getCell('A4').value = `Referências: ${referencias}`

  const cabecalho = aba.getRow(5)
  COLUNAS.forEach((c, i) => {
    const cel = cabecalho.getCell(i + 1)
    cel.value = c.titulo
    cel.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } }
    cel.alignment = { vertical: 'middle', wrapText: true }
    cel.border = BORDAS
  })

  let linha = 6
  const linhasDasEtapas = []

  for (const etapa of etapas) {
    const doEtapa = itens.filter((i) => i.etapa_id === etapa.id)
    const linhaEtapa = linha
    linhasDasEtapas.push(linhaEtapa)
    const primeira = linhaEtapa + 1
    const ultima = linhaEtapa + doEtapa.length

    const rEtapa = aba.getRow(linhaEtapa)
    rEtapa.getCell(1).value = String(etapa.numero)
    rEtapa.getCell(4).value = etapa.nome.toUpperCase()
    rEtapa.getCell(9).value = doEtapa.length
      ? { formula: `SUM(I${primeira}:I${ultima})`, result: Number(etapa.subtotal) }
      : 0
    rEtapa.getCell(9).numFmt = MOEDA
    for (let c = 1; c <= 9; c++) {
      const cel = rEtapa.getCell(c)
      cel.font = { bold: true, color: { argb: AZUL } }
      cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL_CLARO } }
      cel.border = BORDAS
    }
    linha++

    for (const item of doEtapa) {
      const r = aba.getRow(linha)
      r.getCell(1).value = String(item.numero)
      r.getCell(2).value = item.fonte
      r.getCell(3).value = item.codigo || ''
      r.getCell(4).value = item.descricao
      r.getCell(5).value = item.unidade
      r.getCell(6).value = Number(item.quantidade)
      r.getCell(7).value = Number(item.preco_unitario)
      r.getCell(8).value = { formula: `ROUND(G${linha}*(1+$B$3),2)`, result: Number(item.preco_com_bdi) }
      r.getCell(9).value = { formula: `ROUND(F${linha}*H${linha},2)`, result: Number(item.total) }
      r.getCell(6).numFmt = QUANTIDADE
      r.getCell(7).numFmt = MOEDA
      r.getCell(8).numFmt = MOEDA
      r.getCell(9).numFmt = MOEDA
      r.getCell(4).alignment = { wrapText: true, vertical: 'top' }
      for (let c = 1; c <= 9; c++) r.getCell(c).border = BORDAS
      linha++
    }
  }

  const rTotal = aba.getRow(linha)
  rTotal.getCell(8).value = 'TOTAL c/ BDI'
  rTotal.getCell(9).value = linhasDasEtapas.length
    ? { formula: linhasDasEtapas.map((l) => `I${l}`).join('+'), result: Number(total) }
    : 0
  rTotal.getCell(9).numFmt = MOEDA
  for (let c = 1; c <= 9; c++) {
    const cel = rTotal.getCell(c)
    cel.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } }
    cel.border = BORDAS
  }

  aba.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
  return livro.xlsx.writeBuffer()
}

export async function exportarExcel(dados) {
  const buffer = await gerarPlanilha(dados)
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomeDoArquivo(dados.orcamento, dados.obra)
  a.click()
  URL.revokeObjectURL(url)
}