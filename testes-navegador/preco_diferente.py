"""QA do preço diferente por produtor na carga: produtor à vista (menor) e arrendamento a prazo (maior).
Cada linha da carga pode ter o R$ do kg do produtor e o do arrendamento; vazio = preço da carga.
Uso: python preco_diferente.py [pasta-de-saida] [endereço]   (padrão: build em http://localhost:8765/)"""
import asyncio, sys, os, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import preparar, pular_tour
from insumos import ir, adicionar, limpar_toasts
from playwright.async_api import async_playwright
SAIDA = sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()
U = sys.argv[2] if len(sys.argv) > 2 else 'http://localhost:8765/'
CHROME = next((c for c in [r'C:\Program Files\Google\Chrome\Application\chrome.exe', '/usr/bin/google-chrome'] if os.path.exists(c)), None)
R = []
def ok(n, c, x=''): R.append(('PASS' if c else 'FALHA', n, x))
PROD = '[data-item] [data-campo-item=preco_produtor]'
ARR = '[data-item] [data-campo-item=preco_arrendamento]'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900})
        pg = await ctx.new_page()
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and erros.append(m.text))
        await preparar(pg, U, exemplo=False); await pular_tour(pg)
        await ir(pg, 'ajustes')
        await pg.click('[data-secao=modulos] summary'); await pg.check('[data-modulo-resina]'); await pg.wait_for_timeout(800)
        await ir(pg, 'resina-cadastros')
        for n in ['Fernando', 'Itacury']:
            await adicionar(pg, 'resina_produtores', {'nome': n, 'arrendamento': 40})
        await adicionar(pg, 'resina_precos', {'inicio': '2026-01-01', 'valor_kg': '500'})

        # carga de 2.000 kg: Fernando 10 Tbs e Itacury 10 Tbs, 40% de arrendamento, R$ 5,00
        await ir(pg, 'carga'); await pg.wait_for_timeout(1200)
        await pg.fill('#c-peso-chegada', '2000')
        for nome in ['Fernando', 'Itacury']:
            await pg.click('[data-adicionar]'); await pg.wait_for_timeout(150)
            await pg.locator('[data-item] select').last.select_option(label=nome); await pg.wait_for_timeout(150)
            await pg.locator('[data-item] [data-campo-item=tbs]').last.fill('10')
        await pg.wait_for_timeout(200)
        v0 = await pg.locator('[data-item] [data-valores]').first.inner_text()
        ok('sem preço diferente: produtor R$ 3.000 e arrendamento R$ 2.000', 'R$ 3.000,00' in v0 and 'R$ 2.000,00' in v0, v0)
        ok('campos de preço fechados no começo', await pg.locator(PROD).count() == 0)

        # abre "preço diferente" no Fernando: produtor 4,50 (à vista) e arrendamento 5,50 (a prazo)
        await pg.locator('[data-item]').first.locator('[data-preco-diferente]').click(); await pg.wait_for_timeout(200)
        ok('abriu os dois campos só no Fernando', await pg.locator(PROD).count() == 1 and await pg.locator(ARR).count() == 1)
        ok('foco foi para o preço do produtor', await pg.evaluate("document.activeElement?.dataset.campoItem") == 'preco_produtor')
        ok('exemplo do campo é o preço da carga', await pg.locator(PROD).get_attribute('placeholder') == '5,00')
        await pg.locator(PROD).fill('450'); await pg.locator(ARR).fill('550'); await pg.wait_for_timeout(200)
        await pg.locator('#c-obs').click()
        v1 = await pg.locator('[data-item] [data-valores]').first.inner_text()
        ok('Fernando: produtor 600 kg × 4,50 = R$ 2.700', 'Produtor R$ 2.700,00' in v1, v1)
        ok('Fernando: arrendamento 400 kg × 5,50 = R$ 2.200', 'Arrendamento R$ 2.200,00' in v1, v1)
        ok('Fernando: valor = R$ 4.900', 'Valor R$ 4.900,00' in v1, v1)
        ok('mostra o R$/kg de cada parte', '4,50/kg' in v1 and '5,50/kg' in v1, v1)
        v2 = await pg.locator('[data-item] [data-valores]').nth(1).inner_text()
        ok('Itacury continua no preço da carga', 'R$ 3.000,00' in v2 and 'R$ 2.000,00' in v2 and '/kg' not in v2, v2)
        tot = await pg.inner_text('[data-totais]')
        ok('totais: valor 9.900, produtores 5.700, arrendamento 4.200', all(x in tot for x in ['R$ 9.900,00', 'R$ 5.700,00', 'R$ 4.200,00']), tot)
        await pg.screenshot(path=os.path.join(SAIDA, 'preco-diferente.png'), full_page=True)

        # mudar o preço da carga não mexe no preço próprio do Fernando
        await pg.fill('#c-preco', '600'); await pg.wait_for_timeout(200)
        v1b = await pg.locator('[data-item] [data-valores]').first.inner_text()
        ok('preço da carga mudou, Fernando mantém os dele', 'Produtor R$ 2.700,00' in v1b and 'Arrendamento R$ 2.200,00' in v1b, v1b)
        ok('exemplo do campo acompanha o preço da carga', await pg.locator(PROD).get_attribute('placeholder') == '6,00')
        await pg.fill('#c-preco', '500'); await pg.wait_for_timeout(200)

        await limpar_toasts(pg); await pg.click('button[type=submit]'); await pg.wait_for_timeout(1000)
        ok('salvou', (await pg.inner_text('#titulo-pagina')) == 'Cargas')
        lista = await pg.inner_text('#conteudo')
        ok('lista: selo "Preço diferente por produtor"', 'Preço diferente por produtor' in lista)
        ok('lista: valor e arrendamento certos', 'R$ 9.900,00' in lista and 'Arrendamento R$ 4.200,00' in lista, lista[:300])

        # abrir de novo: os preços estão lá
        await pg.locator('#conteudo a[href^="#carga/"]').first.click(); await pg.wait_for_timeout(1500)
        ok('ao abrir de novo, campos abertos com os preços', await pg.locator(PROD).count() == 1
           and await pg.locator(PROD).input_value() == '4,50' and await pg.locator(ARR).input_value() == '5,50',
           [await pg.locator(PROD).input_value() if await pg.locator(PROD).count() else None])

        # celular: sem rolagem para o lado
        await pg.set_viewport_size({'width': 375, 'height': 800}); await pg.wait_for_timeout(300)
        larg = await pg.evaluate('document.documentElement.scrollWidth')
        ok('celular: sem rolagem lateral', larg <= 375, larg)
        await pg.screenshot(path=os.path.join(SAIDA, 'preco-diferente-celular.png'), full_page=True)
        await pg.set_viewport_size({'width': 1280, 'height': 900}); await pg.wait_for_timeout(200)

        # "Usar o preço da carga" fecha e volta ao normal
        await pg.locator('[data-item]').first.locator('[data-preco-diferente]').click(); await pg.wait_for_timeout(200)
        ok('fechou os campos', await pg.locator(PROD).count() == 0)
        v3 = await pg.locator('[data-item] [data-valores]').first.inner_text()
        ok('voltou ao preço da carga', 'R$ 3.000,00' in v3 and 'R$ 2.000,00' in v3, v3)
        await limpar_toasts(pg); await pg.click('button[type=submit]'); await pg.wait_for_timeout(1000)
        lista = await pg.inner_text('#conteudo')
        ok('salvou sem o selo', 'Preço diferente por produtor' not in lista and 'R$ 10.000,00' in lista)

        ok('sem erros no console', not erros, erros[:3])
        await b.close()

asyncio.run(main())
for r in R: print(*r)
print(f"{sum(r[0] == 'PASS' for r in R)} passaram, {sum(r[0] != 'PASS' for r in R)} falharam")
