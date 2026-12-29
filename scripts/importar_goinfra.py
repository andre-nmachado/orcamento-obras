"""T39: importação da GOINFRA Obras Civis — semiautomática (RN-35).

Como funciona:
1. O André baixa no site da GOINFRA os dois relatórios "Composição do Serviço" (com e sem desoneração).
2. Renomeia, coloca na pasta dados/ e dá git push:
     GOINFRA-AAAA-MM-com-desoneracao.xls
     GOINFRA-AAAA-MM-sem-desoneracao.xls
3. O GitHub roda este programa: lê os dois arquivos do mês mais recente, confere e manda para
   a função goinfra_importar, que troca só a GOINFRA, de uma vez.

Qualquer problema faz o processo FALHAR com mensagem clara (o GitHub avisa por e-mail)
e a base antiga continua intacta.
Segredos (nunca no código): SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY, guardados no GitHub.
"""
import json, os, re, sys

import requests
import xlrd  # lê o formato .xls antigo, que a openpyxl não lê

PASTA = 'dados'
MINIMO_SERVICOS = 1500
REGIMES = ('com', 'sem')  # com desoneração, sem desoneração


def falhar(msg):
    print(f'ERRO: {msg}')
    sys.exit(1)


def arquivos_do_mes():
    """Acha o mês mais recente na pasta e exige os dois arquivos dele."""
    achados = {}
    for nome in sorted(os.listdir(PASTA)):
        if not nome.upper().startswith('GOINFRA'):
            continue
        m = re.fullmatch(r'GOINFRA-(\d{4})-(0[1-9]|1[0-2])-(com|sem)-desoneracao\.xls', nome)
        if not m:
            falhar(f'nome de arquivo fora do padrão: {nome}. '
                   'Use GOINFRA-AAAA-MM-com-desoneracao.xls e GOINFRA-AAAA-MM-sem-desoneracao.xls')
        achados.setdefault((m[1], m[2]), {})[m[3]] = os.path.join(PASTA, nome)
    if not achados:
        falhar(f'nenhum arquivo da GOINFRA na pasta {PASTA}/')
    ano, mes = max(achados)
    for regime in REGIMES:
        if regime not in achados[(ano, mes)]:
            falhar(f'falta o arquivo GOINFRA-{ano}-{mes}-{regime}-desoneracao.xls na pasta {PASTA}/')
    return f'{mes}/{ano}', achados[(ano, mes)]


def ler_relatorio(caminho, regime, data_base):
    """Lê um relatório. Cada serviço é um bloco: Tabela / Serviço / insumos / BDI / Preço unitário total."""
    nome = os.path.basename(caminho)
    try:
        planilha = xlrd.open_workbook(caminho).sheet_by_index(0)
    except Exception as e:
        falhar(f'não consegui abrir {nome}: {e}')

    servicos = {}
    tabela_ok = bdi_ok = False
    codigo = None  # serviço do bloco atual, ainda sem preço
    for i in range(planilha.nrows):
        linha = [c for c in planilha.row_values(i) if c != '']
        if not linha:
            continue
        inicio, fim = str(linha[0]).strip(), linha[-1]

        if inicio.startswith('Tabela de preços:'):
            if codigo:
                falhar(f'{nome}: o serviço {codigo} está sem preço')
            if 'OBRAS CIVIS' not in inicio:
                falhar(f'{nome}: a tabela não é a de Obras Civis: {inicio}')
            if not inicio.endswith(f'- {regime.upper()} DESONERAÇÃO'):
                falhar(f'{nome}: o nome diz "{regime} desoneração", mas a tabela é: {inicio}')
            m = re.fullmatch(r'Data base: \d{2}/(\d{2}/\d{4})', str(fim).strip())
            if not m:
                falhar(f'{nome}: data-base ilegível na linha {i + 1}: {fim!r}')
            if m[1] != data_base:
                falhar(f'{nome}: o nome diz {data_base}, mas o relatório diz {m[1]}')
            tabela_ok, bdi_ok = True, False

        elif inicio.startswith('Serviço:'):
            m = re.fullmatch(r'Serviço: (\d+) - (.+)', inicio, re.S)
            unidade = str(fim).strip()
            if not tabela_ok or not m or not unidade.startswith('Unidade:'):
                falhar(f'{nome}: serviço ilegível na linha {i + 1}: {inicio[:80]}')
            codigo = m[1]  # texto, para manter o zero à esquerda (020100)
            if codigo in servicos:
                falhar(f'{nome}: o código {codigo} aparece mais de uma vez')
            descricao, unidade = m[2].strip(), unidade.removeprefix('Unidade:').strip()
            if not descricao or not unidade:
                falhar(f'{nome}: o serviço {codigo} está sem descrição ou unidade')

        elif inicio.startswith('BDI:'):
            if inicio != 'BDI: 0,00%' or fim != 0:
                falhar(f'{nome}: o relatório tem BDI ({inicio}). Emita de novo com BDI de 0%')
            bdi_ok = True

        elif inicio.startswith('Preço unitário total'):
            if not codigo or not bdi_ok:
                falhar(f'{nome}: formato inesperado na linha {i + 1}')
            if not isinstance(fim, (int, float)) or fim <= 0:
                falhar(f'{nome}: o serviço {codigo} está sem preço')
            if abs(fim - round(fim, 2)) > 1e-6:
                falhar(f'{nome}: o preço do serviço {codigo} tem mais de 2 casas decimais: {fim}')
            servicos[codigo] = (descricao, unidade, round(fim, 2))
            codigo, tabela_ok = None, False

    if codigo:
        falhar(f'{nome}: o serviço {codigo} está sem preço (o arquivo pode estar cortado)')
    if len(servicos) < MINIMO_SERVICOS:
        falhar(f'{nome}: só {len(servicos)} serviços (esperado pelo menos {MINIMO_SERVICOS})')
    return servicos


def juntar(com, sem, data_base):
    """Une os dois regimes. Código, descrição e unidade precisam ser iguais nos dois arquivos."""
    if set(com) != set(sem):
        falhar(f'os dois arquivos têm códigos diferentes: {sorted(set(com) ^ set(sem))[:10]}')
    diferentes = [c for c in com if com[c][:2] != sem[c][:2]]
    if diferentes:
        falhar(f'descrição ou unidade diferente entre os dois arquivos: {diferentes[:10]}')
    return [{'codigo': c, 'descricao': sem[c][0], 'unidade': sem[c][1],
             'preco_nao_desonerado': sem[c][2], 'preco_desonerado': com[c][2],
             'data_base': data_base} for c in sem]


def enviar(linhas):
    url = os.environ['SUPABASE_URL'].rstrip('/')
    chave = os.environ['SUPABASE_SERVICE_ROLE_KEY']
    # Chave nova (sb_secret_...): só no cabeçalho apikey. Chave antiga (começa com eyJ): também no Authorization.
    cabecalhos = {'apikey': chave, 'Content-Type': 'application/json'}
    if chave.startswith('eyJ'):
        cabecalhos['Authorization'] = f'Bearer {chave}'
    r = requests.post(f'{url}/rest/v1/rpc/goinfra_importar', headers=cabecalhos,
                      data=json.dumps({'p_dados': linhas}), timeout=300)
    if r.status_code >= 300:
        falhar(f'o banco recusou a importação: {r.status_code} {r.text[:500]}')
    return r.json()


def main():
    data_base, arquivos = arquivos_do_mes()
    print(f'Mês: {data_base}')
    com = ler_relatorio(arquivos['com'], 'com', data_base)
    sem = ler_relatorio(arquivos['sem'], 'sem', data_base)
    linhas = juntar(com, sem, data_base)
    print(f'Importados {enviar(linhas)} serviços da GOINFRA, data-base {data_base}.')
    exemplo = next((l for l in linhas if l['codigo'] == '020100'), linhas[0])
    print(f'Conferência: {exemplo["codigo"]} = R$ {exemplo["preco_nao_desonerado"]} (não des.) / '
          f'R$ {exemplo["preco_desonerado"]} (des.)')


if __name__ == '__main__':
    main()
