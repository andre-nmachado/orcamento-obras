"""T30: importação automática mensal do SINAPI (composições de Goiás).

Roda no GitHub Actions. Passos:
1. Descobre qual data-base está hoje no banco.
2. Tenta baixar o mês seguinte no site da Caixa. Se ainda não foi publicado, para sem erro.
3. Extrai as composições de Goiás (não desonerado e desonerado) e confere o arquivo.
4. Manda tudo para a função sinapi_importar, que troca a base de uma vez só.

Qualquer problema faz o processo FALHAR com mensagem clara (o GitHub avisa por e-mail).
Segredos (nunca no código): SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY, guardados no GitHub.
"""
import io, json, os, re, sys, zipfile
from datetime import date

import openpyxl
import requests

UF = 'GO'
URL_CAIXA = 'https://www.caixa.gov.br/Downloads/sinapi-relatorios-mensais/SINAPI-{ano}-{mes:02d}-formato-xlsx.zip'
MINIMO_COMPOSICOES = 5000

SUPABASE_URL = os.environ['SUPABASE_URL'].rstrip('/')
CHAVE = os.environ['SUPABASE_SERVICE_ROLE_KEY']
# Chave nova (sb_secret_...): vai só no cabeçalho apikey. Chave antiga (JWT, começa com eyJ): vai também no Authorization.
CABECALHOS = {'apikey': CHAVE, 'Content-Type': 'application/json'}
if CHAVE.startswith('eyJ'):
    CABECALHOS['Authorization'] = f'Bearer {CHAVE}'


def falhar(msg):
    print(f'ERRO: {msg}')
    sys.exit(1)


def data_base_atual():
    r = requests.get(f'{SUPABASE_URL}/rest/v1/sinapi_composicoes?select=data_base&limit=1',
                     headers=CABECALHOS, timeout=30)
    r.raise_for_status()
    dados = r.json()
    return dados[0]['data_base'] if dados else None


def proximo_mes(data_base):
    if data_base is None:  # banco vazio: começa pelo mês passado
        hoje = date.today()
        return (hoje.year, hoje.month - 1) if hoje.month > 1 else (hoje.year - 1, 12)
    mes, ano = map(int, data_base.split('/'))
    return (ano, mes + 1) if mes < 12 else (ano + 1, 1)


def baixar(ano, mes):
    url = URL_CAIXA.format(ano=ano, mes=mes)
    print(f'Baixando {url}')
    r = requests.get(url, timeout=300, headers={'User-Agent': 'orcamento-obras/1.0'})
    if r.status_code == 404:
        return None
    r.raise_for_status()
    if not r.content.startswith(b'PK'):
        falhar('o arquivo baixado não é um ZIP (o site da Caixa pode ter mudado)')
    return r.content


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
        cod = r[1]
        if isinstance(cod, str):
            m = re.search(r'MATCH\((\d+),', cod) or re.search(r',(\d+)\)$', cod)
            if not m:
                falhar(f'código ilegível na aba {aba}: {cod!r}')
            cod = m.group(1)
        dados[str(int(cod))] = (r[0], r[2], r[3], r[coluna])
    return mes, dados


def numero(v):
    return round(float(v), 2) if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def extrair(conteudo_zip):
    z = zipfile.ZipFile(io.BytesIO(conteudo_zip))
    nomes = [n for n in z.namelist() if re.search(r'SINAPI_Refer.ncia_.*\.xlsx$', n)]
    if len(nomes) != 1:
        falhar(f'esperava 1 planilha de Referência no ZIP, achei {nomes}')
    livro = openpyxl.load_workbook(io.BytesIO(z.read(nomes[0])), read_only=True)
    for aba in ('CSD', 'CCD'):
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
    return mes_nd, linhas


def conferir(linhas):
    if len(linhas) < MINIMO_COMPOSICOES:
        falhar(f'só {len(linhas)} composições (esperado mais de {MINIMO_COMPOSICOES})')
    sem_preco = sum(1 for l in linhas if l['preco_nao_desonerado'] is None or l['preco_desonerado'] is None)
    if sem_preco > len(linhas) * 0.05:
        falhar(f'{sem_preco} composições sem preço em {UF} (mais de 5%)')
    if any(not l['descricao'] or not l['unidade'] for l in linhas):
        falhar('há composições sem descrição ou unidade')


def main():
    atual = data_base_atual()
    print(f'Data-base no banco: {atual or "(vazio)"}')
    ano, mes = proximo_mes(atual)
    conteudo = baixar(ano, mes)
    if conteudo is None:
        print(f'SINAPI {mes:02d}/{ano} ainda não foi publicado. Nada a fazer.')
        return
    data_base, linhas = extrair(conteudo)
    if data_base != f'{mes:02d}/{ano}':
        falhar(f'o arquivo de {mes:02d}/{ano} diz ser de {data_base}')
    conferir(linhas)
    r = requests.post(f'{SUPABASE_URL}/rest/v1/rpc/sinapi_importar', headers=CABECALHOS,
                      data=json.dumps({'p_dados': linhas}), timeout=300)
    if r.status_code >= 300:
        falhar(f'o banco recusou a importação: {r.status_code} {r.text[:500]}')
    print(f'Importadas {r.json()} composições de {UF}, data-base {data_base}.')
    exemplo = next(l for l in linhas if l['codigo'] == '94990') if any(l['codigo'] == '94990' for l in linhas) else linhas[0]
    print(f'Conferência: {exemplo["codigo"]} = R$ {exemplo["preco_nao_desonerado"]} (não des.) / R$ {exemplo["preco_desonerado"]} (des.)')


if __name__ == '__main__':
    main()
