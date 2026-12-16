// =====================================================================
// Dados iniciais: contas, cartões e categorias da planilha.
// Opcionalmente, também lançamentos de exemplo para conhecer o sistema.
// =====================================================================
import { faturaDe, dividirParcelas } from './faturas.js';
import { somarDias, toISO, hoje } from './format.js';
import { criarConsultas, tabelasVazias } from './consulta-local.js';
import { exemplosResina } from '../modulos/resina/exemplo-resina.js';

/** Categorias da planilha que não são de saída */
export const TIPO_PADRAO = {
  Venda: 'entrada',
  'Rendimentos Bancários': 'entrada',
  'Empréstimos Bancários': 'ambos', // entra quando pega, sai quando paga
  'Empréstimos Dívidas': 'ambos',
  'Ajuste Caixa': 'ambos', // corrige o saldo para mais ou para menos
};

/** Retorna as tabelas prontas para começar a usar */
export function dadosIniciais({ comExemplo = false, comResina = false } = {}) {
  const banco = { tabelas: tabelasVazias() };
  const consultar = criarConsultas(banco);
  const inserir = (tabela, obj) => consultar(tabela).insert(obj).executar().data[0];

  const saldos = comExemplo ? [850, 6200, 1450, 300] : [0, 0, 0, 0];
  const contas = Object.fromEntries(
    ['Espécie', 'Conta corrente', 'Nubank', 'Poupança'].map((nome, i) => [nome, saldos[i]])
      .map(([nome, saldo_inicial]) => [nome, inserir('contas', { nome, saldo_inicial }).id]),
  );
  const cartoes = [
    inserir('cartoes', { nome: 'Mercado Pago', dia_fechamento: 3, dia_vencimento: 10 }),
    inserir('cartoes', { nome: 'Nubank', dia_fechamento: 1, dia_vencimento: 8 }),
  ];
  const cat = {};
  [
    ['Cuidados Estéticos', 'Casa', true], ['Jogos', 'Casa', true], ['Roupas', 'Casa', true],
    ['Compras Pessoais', 'Casa', true], ['Lazer', 'Casa', true], ['Pet Despesas', 'Casa', true],
    ['Presentes/Doações', 'Casa', true], ['Ensino', 'Casa', true], ['Saúde/Farmácia', 'Casa', true],
    ['Despesas Fixas Casa', 'Casa', true], ['Alimentação/Produtos Limpeza', 'Casa', true],
    ['Restaurantes/Padarias', 'Casa', true], ['Veículo', 'Casa', true], ["Cigarro/Vap's", 'Casa', true],
    ['Despesas Fazenda', 'Fazenda', false], ['Insumos Fazenda', 'Fazenda', false], ['Cargas', 'Fazenda', false],
    ['Despesas Empresas', 'Empresa', false], ['Jurídico', 'Empresa', false],
    ['Venda', 'Fazenda', false], ['Rendimentos Bancários', 'Financeiro', false],
    ['Empréstimos Bancários', 'Financeiro', false], ['Empréstimos Dívidas', 'Financeiro', false],
    ['Tarifas Bancárias', 'Financeiro', false], ['Ajuste Caixa', 'Financeiro', false],
    ['Assinatura Canais', 'Serviços', false], ['Segurança', 'Serviços', false], ['Telefone', 'Serviços', false],
  ].forEach(([nome, grupo, no_grafico]) => (cat[nome] = inserir('categorias', { nome, grupo, no_grafico, tipo: TIPO_PADRAO[nome] || 'saida' }).id));

  if (comExemplo) {
    exemplos(inserir, { contas, cartoes, cat });
    if (comResina) exemplosResina(inserir); // opcional: os testes antigos contam com a Resina vazia
  }
  return banco.tabelas;
}

// ---------- Lançamentos de exemplo
function exemplos(inserir, { contas, cartoes, cat }) {
  const joao = inserir('pessoas', { nome: 'João', tipo: 'Funcionário' }).id;
  const maria = inserir('pessoas', { nome: 'Maria', tipo: 'Prestador' }).id;

  let vez = 0;
  const autoria = (data) => ({
    criado_em: new Date(`${data}T${String(9 + (vez++ % 10)).padStart(2, '0')}:15:00`).toISOString(),
  });
  const L = (tipo, valor, descricao, categoria, conta, dias, pago, pessoa_id = null) =>
    inserir('lancamentos', {
      tipo, valor, descricao, categoria_id: cat[categoria], conta_id: contas[conta],
      vencimento: somarDias(dias), pago, data_pagamento: pago ? somarDias(Math.min(dias, 0)) : null, pessoa_id,
      ...autoria(somarDias(Math.min(dias, 0))),
    });
  L('saida', 180.9, 'Conta de luz', 'Despesas Fixas Casa', 'Nubank', -6, true);
  L('saida', 2400, 'Salário do João', 'Despesas Fazenda', 'Conta corrente', 2, false, joao);
  L('saida', 650, 'Ração do gado', 'Insumos Fazenda', 'Conta corrente', -2, false);
  L('entrada', 8500, 'Venda de bezerros', 'Venda', 'Conta corrente', -3, true);
  L('saida', 99.9, 'Internet', 'Telefone', 'Nubank', 5, false);
  L('entrada', 38.5, 'Rendimento da poupança', 'Rendimentos Bancários', 'Nubank', -1, true);
  L('saida', 320, 'Diarista', 'Despesas Fixas Casa', 'Espécie', -1, true, maria);
  L('saida', 145, 'Pizzaria', 'Restaurantes/Padarias', 'Nubank', -2, true);
  L('saida', 230, 'Gasolina', 'Veículo', 'Nubank', -1, true);
  L('saida', 189.9, 'Ração e vacina da Mel', 'Pet Despesas', 'Espécie', -3, true);
  L('saida', 420, 'Mensalidade do curso', 'Ensino', 'Conta corrente', 6, false);

  const C = (cartao, dias, total, n, descricao, categoria) => {
    const data_compra = somarDias(dias);
    const compra = inserir('compras_cartao', {
      cartao_id: cartao.id, data_compra, valor_total: total, qtd_parcelas: n, descricao, categoria_id: cat[categoria],
      ...autoria(data_compra),
    });
    dividirParcelas(total, n).forEach((valor, i) =>
      inserir('parcelas', { compra_id: compra.id, numero: i + 1, valor, fatura_mes: faturaDe(cartao, data_compra, i) }),
    );
  };
  C(cartoes[0], -20, 1200, 6, 'Geladeira', 'Despesas Fixas Casa');
  C(cartoes[1], -8, 286.4, 1, 'Supermercado', 'Alimentação/Produtos Limpeza');
  C(cartoes[1], -4, 159.9, 2, 'Tênis', 'Roupas');
  C(cartoes[1], -3, 74, 1, 'Farmácia', 'Saúde/Farmácia');
  C(cartoes[0], -15, 540, 3, 'Peças do trator', 'Despesas Fazenda');
  C(cartoes[0], -35, 210, 1, 'Presente de aniversário', 'Presentes/Doações');

  // Meses anteriores, para o relatório ter histórico
  const base = hoje();
  [[1, 3100], [2, 2750], [3, 3380], [4, 2900], [5, 3050]].forEach(([m, total]) => {
    const d = new Date(base.getFullYear(), base.getMonth() - m, 12);
    [['Alimentação/Produtos Limpeza', 0.34], ['Despesas Fixas Casa', 0.28], ['Veículo', 0.14], ['Restaurantes/Padarias', 0.1], ['Lazer', 0.08], ['Saúde/Farmácia', 0.06]]
      .forEach(([c, p], i) => inserir('lancamentos', {
        tipo: 'saida', valor: Math.round(total * p), descricao: c, categoria_id: cat[c],
        conta_id: contas['Conta corrente'], vencimento: toISO(new Date(d.getFullYear(), d.getMonth(), 5 + i * 3)), pago: true,
      }));
    inserir('lancamentos', {
      tipo: 'entrada', valor: 7000 + m * 250, descricao: 'Venda', categoria_id: cat.Venda, conta_id: contas['Conta corrente'],
      vencimento: toISO(d), pago: true,
    });
  });

  // Histórico mais antigo (6 a 24 meses atrás), para a Análise comparar com o ano anterior.
  // As entradas somam exatamente os gastos desse histórico: o saldo das contas não muda.
  let semente = 7;
  const sorteio = () => ((semente = (semente * 16807) % 2147483647) - 1) / 2147483646;
  const SAZONAL = [1.12, 0.95, 1.0, 0.97, 1.02, 1.05, 1.1, 0.98, 1.0, 1.04, 1.08, 1.25];
  const CASA = [['Alimentação/Produtos Limpeza', 0.32], ['Despesas Fixas Casa', 0.27], ['Veículo', 0.13], ['Restaurantes/Padarias', 0.1], ['Lazer', 0.07], ['Saúde/Farmácia', 0.06], ['Roupas', 0.05]];
  let gastoTotal = 0, entradaTotal = 0;
  const vendas = [];
  for (let m = 24; m >= 6; m--) {
    const d = new Date(base.getFullYear(), base.getMonth() - m, 1);
    const ano = d.getFullYear(), mes = d.getMonth();
    const total = Math.round(2700 * SAZONAL[mes] * (0.9 + sorteio() * 0.2) * (1 + (24 - m) * 0.006));
    const dia = (n) => toISO(new Date(ano, mes, Math.min(n, 28)));
    CASA.forEach(([c, peso], i) => {
      const valor = Math.round(total * peso * (0.85 + sorteio() * 0.3) * 100) / 100;
      gastoTotal += valor;
      inserir('lancamentos', { tipo: 'saida', valor, descricao: c, categoria_id: cat[c], conta_id: contas['Conta corrente'], vencimento: dia(4 + i * 3), pago: true }); // mesma conta das vendas: o saldo de cada conta fica igual
    });
    const fazenda = Math.round((900 + sorteio() * 1400) * (mes >= 9 || mes <= 2 ? 1.3 : 0.8) * 100) / 100;
    gastoTotal += fazenda;
    inserir('lancamentos', { tipo: 'saida', valor: fazenda, descricao: 'Insumos e peças', categoria_id: cat[sorteio() < 0.5 ? 'Insumos Fazenda' : 'Despesas Fazenda'], conta_id: contas['Conta corrente'], vencimento: dia(15), pago: true });
    vendas.push(dia(20)); // a venda do mês entra depois, quando o total for conhecido
  }
  // divide o total entre as vendas (umas maiores que as outras), fechando no centavo
  const pesos = vendas.map(() => 0.7 + sorteio() * 0.6);
  const somaPesos = pesos.reduce((a, b) => a + b, 0);
  vendas.forEach((vencimento, i) => {
    const valor = i === vendas.length - 1 ? Math.round((gastoTotal - entradaTotal) * 100) / 100 : Math.round((gastoTotal * pesos[i] / somaPesos) * 100) / 100;
    entradaTotal += valor;
    inserir('lancamentos', { tipo: 'entrada', valor, descricao: 'Venda', categoria_id: cat.Venda, conta_id: contas['Conta corrente'], vencimento, pago: true });
  });
}
