// Lista das cargas do mês
import { brl, esc, dataCompleta, nomeMes } from '../../lib/format.js';
import { store } from '../../lib/store.js';
import { icone, estadoVazio } from '../../lib/ui.js';
import { cargasDoMes } from './dados.js';
import { calcularCarga, codigoCarga, resumoDasCargas } from './calculos.js';
import { kg, numero, quadro, motorista, caminhao, titular, faixaProdutores, nomeProdutor, corProdutor, bolinha, seDesligado } from './comum.js';

/** Nomes dos produtores da carga: "Marcos", "Marcos e João", "Marcos, João e Pedro" ou "Marcos, João, Pedro e mais 2" */
function nomesDosProdutores(itens) {
  const nomes = [...new Set(itens.map((i) => nomeProdutor(i.produtor_id)))];
  if (nomes.length <= 3) return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0] || '';
  return `${nomes.slice(0, 3).join(', ')} e mais ${nomes.length - 3}`;
}

export default {
  titulo: 'Cargas',
  usaMes: true,
  ajuda: `
    <p>As cargas do mês escolhido no topo, da mais nova para a mais antiga. Toque numa carga para ver, mudar ou excluir.</p>
    <p><strong>Procurar</strong>: digite o número, a nota, o destino, o motorista, o caminhão ou o nome do produtor. Os botões com o nome dos produtores mostram só as cargas de cada um, e os totais passam a ser só a parte dele.</p>
    <p>A faixa colorida mostra a parte de cada produtor na carga (pela cor dele).</p>
    <p>O selo de <strong>diferença</strong> aparece quando a carga foi pesada na fazenda e na chegada.</p>
    <p>O selo <strong>Não bate com a nota</strong> aparece quando a carga tem o peso da nota fiscal e os kg da carga são diferentes dele.</p>`,

  async render(el, ctx) {
    if (seDesligado(el)) return;
    const { cargas, itensPorCarga } = await cargasDoMes();
    if (!ctx.aindaAtual()) return;
    const lista = [...cargas].sort((a, b) => (a.data === b.data ? b.numero - a.numero : a.data < b.data ? 1 : -1));
    // produtores do mês, do que mais entregou para o que menos (para os botões de filtro)
    const { produtores } = resumoDasCargas(cargas, itensPorCarga);
    if (filtroCargas.produtor && !produtores.some((p) => p.produtor_id === filtroCargas.produtor)) filtroCargas.produtor = '';

    el.innerHTML = `<div class="grid gap-4 animate-entrar">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-stone-600 dark:text-stone-400">${cargas.length ? `${cargas.length} ${cargas.length === 1 ? 'carga' : 'cargas'} em ${esc(nomeMes(store.mes).toLowerCase())}` : ''}</p>
        <span class="flex flex-wrap gap-2">
          ${cargas.length ? `<a href="#painel" class="btn-neutro">${icone('relatorio')} Ver no painel</a>` : ''}
          <a href="#carga" class="btn-primario">${icone('mais')} Nova carga</a>
        </span>
      </div>
      ${cargas.length ? `
      <section class="card grid gap-3 p-3 sm:p-4" aria-label="Procurar cargas">
        <div class="relative">
          <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-stone-500">${icone('busca', 'size-4')}</span>
          <input type="search" class="campo pl-9" data-busca value="${esc(filtroCargas.busca)}" placeholder="Procurar por número, nota, destino, motorista, caminhão ou produtor" aria-label="Procurar cargas">
        </div>
        ${produtores.length > 1 ? `<div class="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por produtor">
          <button type="button" class="chip" data-produtor="" aria-pressed="${!filtroCargas.produtor}">Todos</button>
          ${produtores.map((p) => `<button type="button" class="chip" data-produtor="${esc(p.produtor_id)}" aria-pressed="${filtroCargas.produtor === p.produtor_id}">${bolinha(corProdutor(p.produtor_id), 'size-2.5')}${esc(nomeProdutor(p.produtor_id))}</button>`).join('')}
        </div>` : ''}
      </section>
      <div data-resultado></div>`
      : `<div class="card">${estadoVazio('Nenhuma carga neste mês', 'Registre a primeira carga: a carreta chega vazia e vai sendo carregada conforme você informa os Tbs de cada produtor.', '<a href="#carga" class="btn-primario">Registrar carga</a>')}</div>`}
    </div>`;
    if (!cargas.length) return;

    const resultado = el.querySelector('[data-resultado]');
    const desenharLista = () => {
      const termo = semAcento(filtroCargas.busca.trim());
      const visiveis = lista.filter((c) => {
        const itens = itensPorCarga.get(c.id) || [];
        if (filtroCargas.produtor && !itens.some((i) => i.produtor_id === filtroCargas.produtor)) return false;
        return !termo || semAcento(textoDaCarga(c, itens)).includes(termo);
      });
      // com produtor escolhido, os totais são só a parte dele
      const { total, produtores: porProd } = resumoDasCargas(visiveis, itensPorCarga);
      const t = filtroCargas.produtor ? { ...(porProd.find((p) => p.produtor_id === filtroCargas.produtor) || { tbs: 0, kg: 0, valor: 0, arrendamento: 0 }) } : total;
      const filtrado = filtroCargas.produtor || termo;
      resultado.innerHTML = `
        <p class="sr-only" role="status">${filtrado ? `${visiveis.length} de ${lista.length} cargas` : ''}</p>
        ${filtrado ? `<p class="mb-2 text-sm text-stone-600 dark:text-stone-400">Mostrando <strong>${visiveis.length}</strong> de ${lista.length} cargas${filtroCargas.produtor ? ` · totais só da parte de <strong>${esc(nomeProdutor(filtroCargas.produtor))}</strong>` : ''}</p>` : ''}
        <div class="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          ${quadro('Tbs', numero(t.tbs, 1))}${quadro('Resina', kg(t.kg))}${quadro('Valor', brl(t.valor))}${quadro('Arrendamento', brl(t.arrendamento))}
        </div>
        ${visiveis.length ? `<ul class="grid gap-3">${visiveis.map((c) => cartaoCarga(c, itensPorCarga.get(c.id) || [])).join('')}</ul>`
          : `<div class="card">${estadoVazio('Nenhuma carga encontrada', 'Troque o que está procurando ou escolha "Todos".', '<button type="button" class="btn-sec" data-limpar-busca>Mostrar todas</button>')}</div>`}`;
    };
    desenharLista();

    el.oninput = (e) => {
      if (!e.target.matches('[data-busca]')) return;
      filtroCargas.busca = e.target.value;
      desenharLista();
    };
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.produtor !== undefined) {
        // clicar de novo no produtor escolhido tira o filtro (volta para Todos)
        filtroCargas.produtor = filtroCargas.produtor === b.dataset.produtor ? '' : b.dataset.produtor;
        el.querySelectorAll('[data-produtor]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.produtor === filtroCargas.produtor)));
        desenharLista();
      } else if (b.dataset.limparBusca !== undefined) {
        filtroCargas.busca = ''; filtroCargas.produtor = '';
        el.querySelector('[data-busca]').value = '';
        el.querySelectorAll('[data-produtor]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.produtor === '')));
        desenharLista();
        el.querySelector('[data-busca]').focus();
      }
    };
  },
};

/** Busca e produtor escolhidos (continuam ao trocar de mês) */
const filtroCargas = { busca: '', produtor: '' };
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Tudo o que dá para procurar numa carga */
function textoDaCarga(c, itens) {
  const cam = caminhao(c.caminhao_id);
  return [codigoCarga(c), c.numero, c.nota, c.destino, c.obs, motorista(c.motorista_id)?.nome, cam?.nome, cam?.descricao,
    titular(c.titular_id)?.nome, dataCompleta(c.data), ...itens.map((i) => nomeProdutor(i.produtor_id))].filter(Boolean).join(' ');
}

function cartaoCarga(c, itens) {
  const r = calcularCarga(c, itens);
  const m = motorista(c.motorista_id), cam = caminhao(c.caminhao_id);
  const dif = r.diferenca;
  return `<li><a href="#carga/${c.id}" class="card block p-4 transition hover:border-brand-300 focus-visible:outline-2 focus-visible:outline-brand-600 dark:hover:border-brand-800">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="font-semibold">${codigoCarga(c)} <span class="font-normal text-stone-600 max-sm:block dark:text-stone-400"><span class="max-sm:hidden">· </span>${dataCompleta(c.data)}</span></p>
        <p class="truncate text-sm text-stone-600 dark:text-stone-400" title="${esc([...new Set(itens.map((i) => nomeProdutor(i.produtor_id)))].join(', '))}">${[m?.nome, cam ? cam.nome : null, nomesDosProdutores(itens)].filter(Boolean).map(esc).join(' · ')}</p>
      </div>
      <p class="shrink-0 text-right"><span class="block font-bold tabular-nums">${brl(r.totais.valor)}</span><span class="text-sm tabular-nums text-stone-600 dark:text-stone-400">${numero(r.totais.tbs, 1)} Tbs · ${kg(r.totais.kg)}</span></p>
    </div>
    <div class="mt-3">${faixaProdutores(itens)}</div>
    <div class="mt-2 flex flex-wrap gap-2">
      <span class="selo selo-neutro">Arrendamento ${brl(r.totais.arrendamento)}</span>
      ${r.itens.some((l) => l.preco_diferente) ? '<span class="selo selo-neutro">Preço diferente por produtor</span>' : ''}
      ${c.nota ? `<span class="selo selo-neutro">Nota ${esc(c.nota)}</span>` : ''}
      ${c.destino ? `<span class="selo selo-neutro max-sm:hidden">Destino: ${esc(c.destino)}</span>` : ''}
      ${c.titular_id ? `<span class="selo selo-neutro max-sm:hidden">${esc(titular(c.titular_id)?.nome ?? 'Conta excluída')}</span>` : ''}
      ${dif ? `<span class="selo ${dif.kg < 0 ? 'selo-aberto' : 'selo-ok'}">Diferença ${dif.kg < 0 ? '−' : '+'}${kg(Math.abs(dif.kg))}</span>` : ''}
      ${r.nota && !r.nota.bate ? `<span class="selo selo-aberto" title="A carga tem ${kg(r.totais.kg)} e a nota fiscal ${kg(r.nota.nota)}">Não bate com a nota: ${r.nota.kg < 0 ? '−' : '+'}${kg(Math.abs(r.nota.kg))}</span>` : ''}
      ${r.avisos.length ? '<span class="selo selo-atraso">Conferir pesos</span>' : ''}
    </div>
  </a></li>`;
}
