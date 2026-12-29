"""T30/T42/T46: importação do SINAPI (composições, insumos e coeficientes de Goiás) — semiautomática.

Como funciona:
1. O André baixa o ZIP do mês no site da Caixa (a Caixa não aceita downloads por robôs).
2. Coloca o ZIP na pasta dados/ do projeto e dá git push.
3. O GitHub roda este programa: pega o ZIP mais recente da pasta dados/, extrai Goiás,
   confere e manda para a função sinapi_importar, que troca a base de uma vez só.

Qualquer problema faz o processo FALHAR com mensagem clara (o GitHub avisa por e-mail)
e a base antiga continua intacta.
Segredos (nunca no código): SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY, guardados no GitHub.
"""
import glob, io, json, os, re, sys, zipfile

import openpyxl
import requests

UF = 'GO'
UF_RESERVA = 'SP'  # insumo sem preço em Goiás usa o de São Paulo, como o próprio SINAPI faz (RN-36)
PASTA = 'dados'
MINIMO_COMPOSICOES = 5000
MINIMO_INSUMOS = 3000
MINIMO_ITENS = 40000
MAXIMO_SEM_PRECO = 0.30  # o SINAPI publica cerca de 20% das composições com custo 0,00

SUPABASE_URL = os.environ['SUPABASE_URL'].rstrip('/')
CHAVE = os.environ['SUPABASE_SERVICE_ROLE_KEY']
# Chave nova (sb_secret_...): vai só no cabeçalho apikey. Chave antiga (JWT, começa com eyJ): vai também no Authorization.
CABECALHOS = {'apikey': CHAVE, 'Content-Type': 'application/json'}
if CHAVE.startswith('eyJ'):
    CABECALHOS['Authorization'] = f'Bearer {CHAVE}'


def falhar(msg):
    print(f'ERRO: {msg}')
    sys.exit(1)


def arquivo_mais_recente():
    arquivos = []
    for caminho in glob.glob(os.path.join(PASTA, '*.zip')):
        m = re.search(r'SINAPI-(\d{4})-(\d{2})-formato-xlsx\.zip$', os.path.basename(caminho))
        if m:
            arquivos.append((int(m.group(1)), int(m.group(2)), caminho))
    if not arquivos:
        falhar(f'nenhum arquivo SINAPI-AAAA-MM-formato-xlsx.zip na pasta {PASTA}/')
    return max(arquivos)


def data_base_atual():
    r = requests.get(f'{SUPABASE_URL}/rest/v1/composicoes_referencia?fonte=eq.SINAPI&select=data_base&limit=1',
                     headers=CABECALHOS, timeout=30)
    r.raise_for_status()
    dados = r.json()
    return dados[0]['data_base'] if dados else None


def ler_codigo(cod, aba):
    """Na planilha, o código pode ser um número ou uma fórmula de link que contém o número."""
    if isinstance(cod, str) and not cod.strip().isdigit():
        m = re.search(r'MATCH\((\d+),', cod) or re.search(r',(\d+)\)$', cod)
        if not m:
            falhar(f'código ilegível na aba {aba}: {cod!r}')
        cod = m.group(1)
    return str(int(cod))


def ler_aba(livro, aba):
    ws = livro[aba]
    mes = None; linha_uf = None; coluna = None; dados = {}
    for i, r in enumerate(ws.iter_rows(values_only=True)):
        if i == 2:
            mes = r[1]
        if i == 8:
            linha_uf = r
        if i == 9:
            if not linha_uf or UF not in linha_uf:
                falhar(f'não achei a coluna de {UF} na aba {aba} (o formato pode ter mudado)')
            coluna = linha_uf.index(UF)
            if r[coluna] != 'Custo (R$)':
                falhar(f'cabeçalho inesperado na aba {aba}: {r[coluna]!r}')
            continue
        if i < 10 or r[1] is None:
            continue
        dados[ler_codigo(r[1], aba)] = (r[0], r[2], r[3], r[coluna])
    return mes, dados


def numero(v):
    if not isinstance(v, (int, float)) or isinstance(v, bool):
        return None
    return round(float(v), 2) or None  # custo 0,00 quer dizer "sem preço" (RN-43)


def ler_aba_insumos(livro, aba):
    """Lê ISD (não desonerado) ou ICD (desonerado). Preço de Goiás; se não houver, o de São Paulo."""
    ws = livro[aba]
    mes = None; col = col_reserva = None; dados = {}
    for i, r in enumerate(ws.iter_rows(values_only=True)):
        if i == 2:
            mes = r[1]
        if i == 9:
            if UF not in r or UF_RESERVA not in r or str(r[1]).split() != ['Código', 'do', 'Insumo']:
                falhar(f'cabeçalho inesperado na aba {aba} (o formato pode ter mudado)')
            col, col_reserva = r.index(UF), r.index(UF_RESERVA)
        if i < 10 or r[1] is None:
            continue
        preco, reserva = numero(r[col]), False
        if preco is None:
            preco, reserva = numero(r[col_reserva]), True
        dados[str(int(r[1]))] = (r[0], r[2], r[3], preco, reserva)
    return mes, dados


def extrair_insumos(livro, data_base):
    mes_nd, nao_des = ler_aba_insumos(livro, 'ISD')
    mes_de, des = ler_aba_insumos(livro, 'ICD')
    if mes_nd != data_base or mes_de != data_base:
        falhar(f'os insumos são de outro mês: {mes_nd} e {mes_de} (composições: {data_base})')
    if set(nao_des) != set(des):
        falhar('as abas de insumos desonerado e não desonerado têm códigos diferentes')
    insumos = []
    for cod, (classe, desc, unid, preco, reserva) in nao_des.items():
        if reserva != des[cod][4]:
            falhar(f'o insumo {cod} tem preço em {UF} só em um dos regimes')
        insumos.append({
            'codigo': cod,
            'descricao': (desc or '').strip(),
            'unidade': (unid or '').strip(),
            'classificacao': (classe or '').strip(),
            'preco_nao_desonerado': preco,
            'preco_desonerado': des[cod][3],
            'preco_sp': reserva,
            'data_base': data_base,
        })
    return insumos


def extrair_itens(livro, linhas, insumos, data_base):
    """Lê a aba Analítico: do que é feita cada composição, com os coeficientes (RN-42)."""
    composicoes = {l['codigo'] for l in linhas}
    na_base = {'COMPOSICAO': composicoes, 'INSUMO': {x['codigo'] for x in insumos}}
    itens = []; zerados = fora = 0
    for i, r in enumerate(livro['Analítico'].iter_rows(values_only=True)):
        if i == 2 and r[1] != data_base:
            falhar(f'a aba Analítico é de outro mês: {r[1]}')
        if i == 9 and [str(c).split()[0] for c in r[1:7]] != ['Código', 'Tipo', 'Código', 'Descrição', 'Unidade', 'Coeficiente']:
            falhar('cabeçalho inesperado na aba Analítico (o formato pode ter mudado)')
        if i < 10 or r[1] is None or not r[2]:  # sem tipo de item = linha de título da composição
            continue
        comp, tipo, cod, coef = ler_codigo(r[1], 'Analítico'), r[2], ler_codigo(r[3], 'Analítico'), r[6]
        if tipo not in na_base or comp not in composicoes or not isinstance(coef, (int, float)) or coef < 0:
            falhar(f'item ilegível na aba Analítico, linha {i + 1}')
        if coef == 0:  # coeficiente zero não muda o custo
            zerados += 1
            continue
        item = [comp, tipo[0], cod, coef]
        if cod not in na_base[tipo]:  # item sem preço: não está na base, então leva descrição e unidade
            item += [(r[4] or '').strip(), (r[5] or '').strip()]
            fora += 1
        itens.append(item)
    if len(itens) < MINIMO_ITENS:
        falhar(f'só {len(itens)} itens de composição (esperado mais de {MINIMO_ITENS})')
    if {x[0] for x in itens} != composicoes:
        falhar('há composições sem nenhum item na aba Analítico')
    print(f'Itens de composição: {len(itens)} ({fora} fora da base de preços, {zerados} com coeficiente zero ignorados)')
    return itens


def conferir_insumos(insumos):
    if len(insumos) < MINIMO_INSUMOS:
        falhar(f'só {len(insumos)} insumos (esperado mais de {MINIMO_INSUMOS})')
    ruins = [x['codigo'] for x in insumos if not (x['descricao'] and x['unidade'] and x['classificacao']
                                                  and x['preco_nao_desonerado'] and x['preco_desonerado'])]
    if ruins:
        falhar(f'{len(ruins)} insumos sem descrição, unidade ou preço: {ruins[:10]}')
    print(f'Insumos com preço de {UF_RESERVA}: {sum(x["preco_sp"] for x in insumos)} de {len(insumos)}')


def extrair(conteudo_zip):
    z = zipfile.ZipFile(io.BytesIO(conteudo_zip))
    nomes = [n for n in z.namelist() if re.search(r'SINAPI_Refer.ncia_.*\.xlsx$', n)]
    if len(nomes) != 1:
        falhar(f'esperava 1 planilha de Referência no ZIP, achei {nomes}')
    livro = openpyxl.load_workbook(io.BytesIO(z.read(nomes[0])), read_only=True)
    for aba in ('CSD', 'CCD', 'ISD', 'ICD', 'Analítico'):
        if aba not in livro.sheetnames:
            falhar(f'aba {aba} não existe (o formato pode ter mudado)')
    mes_nd, nao_des = ler_aba(livro, 'CSD')
    mes_de, des = ler_aba(livro, 'CCD')
    if mes_nd != mes_de or not re.fullmatch(r'(0[1-9]|1[0-2])/\d{4}', str(mes_nd)):
        falhar(f'meses de referência inconsistentes: {mes_nd} e {mes_de}')
    if set(nao_des) != set(des):
        falhar('as abas desonerado e não desonerado têm códigos diferentes')
    linhas = []
    for cod, (grupo, desc, unid, preco) in nao_des.items():
        linhas.append({
            'codigo': cod,
            'descricao': (desc or '').strip(),
            'unidade': (unid or '').strip(),
            'grupo': (grupo or '').strip(),
            'preco_nao_desonerado': numero(preco),
            'preco_desonerado': numero(des[cod][3]),
            'data_base': mes_nd,
        })
    insumos = extrair_insumos(livro, mes_nd)
    return mes_nd, linhas, insumos, extrair_itens(livro, linhas, insumos, mes_nd)


def conferir(linhas):
    if len(linhas) < MINIMO_COMPOSICOES:
        falhar(f'só {len(linhas)} composições (esperado mais de {MINIMO_COMPOSICOES})')
    sem_preco = sum(1 for l in linhas if l['preco_nao_desonerado'] is None or l['preco_desonerado'] is None)
    if sem_preco > len(linhas) * MAXIMO_SEM_PRECO:
        falhar(f'{sem_preco} composições sem preço em {UF} (mais de {MAXIMO_SEM_PRECO:.0%})')
    print(f'Sem preço em {UF}: {sem_preco} de {len(linhas)} composições')
    if any(not l['descricao'] or not l['unidade'] for l in linhas):
        falhar('há composições sem descrição ou unidade')


def mes_ano(data_base):
    mes, ano = map(int, data_base.split('/'))
    return (ano, mes)


def main():
    ano, mes, caminho = arquivo_mais_recente()
    print(f'Arquivo: {caminho}')
    atual = data_base_atual()
    print(f'Data-base no banco: {atual or "(vazio)"}')
    if atual and mes_ano(atual) > (ano, mes):
        falhar(f'o arquivo ({mes:02d}/{ano}) é mais antigo que a base atual ({atual})')

    with open(caminho, 'rb') as f:
        data_base, linhas, insumos, itens = extrair(f.read())
    if data_base != f'{mes:02d}/{ano}':
        falhar(f'o nome do arquivo diz {mes:02d}/{ano}, mas a planilha diz {data_base}')
    conferir(linhas)
    conferir_insumos(insumos)

    r = requests.post(f'{SUPABASE_URL}/rest/v1/rpc/sinapi_importar', headers=CABECALHOS,
                      data=json.dumps({'p_dados': linhas, 'p_insumos': insumos, 'p_itens': itens}), timeout=300)
    if r.status_code >= 300:
        falhar(f'o banco recusou a importação: {r.status_code} {r.text[:500]}')
    print(f'Importados {r.json()} composições, {len(insumos)} insumos e {len(itens)} itens do SINAPI, data-base {data_base}.')
    exemplo = next((l for l in linhas if l['codigo'] == '94990'), linhas[0])
    print(f'Conferência: {exemplo["codigo"]} = R$ {exemplo["preco_nao_desonerado"]} (não des.) / '
          f'R$ {exemplo["preco_desonerado"]} (des.)')


if __name__ == '__main__':
    main()