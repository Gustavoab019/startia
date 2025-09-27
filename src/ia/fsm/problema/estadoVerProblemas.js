// src/ia/fsm/problema/estadoVerProblemas.js
const {
  listarProblemasPorObra,
  obterProblema,
  atualizarStatusProblema,
  listarRespostasProblema,
  listarHistoricoProblema
} = require('../../../domains/problema/problema.service');
const { obterObraAtiva } = require('../../../domains/obra/obra.service');

module.exports = async function estadoVerProblemas(colaborador, mensagem = '') {
  const comando = mensagem ? mensagem.toString().trim().toLowerCase() : '';

  if (colaborador.etapaCadastro === 'gerenciando_problemas') {
    return await gerenciarProblemaSelecionado(colaborador, comando);
  }

  return await listarProblemasDisponiveis(colaborador, comando);
};

async function listarProblemasDisponiveis(colaborador, comando) {
  const obraAtiva = await obterObraAtiva(colaborador);

  if (!obraAtiva) {
    return {
      resposta: '❌ Você não possui uma obra ativa. Entre em uma obra para ver os problemas registrados.',
      etapaNova: 'menu'
    };
  }

  if (['menu', '0'].includes(comando)) {
    colaborador.tempProblemasIds = undefined;
    colaborador.tempProblemaSelecionadoId = undefined;
    colaborador.subEstadoProblema = undefined;
    colaborador.etapaCadastro = 'menu';
    await colaborador.save();

    return {
      resposta: '🔙 Voltando ao menu principal...',
      etapaNova: 'menu'
    };
  }

  const filtrosComandos = {
    abertos: 'aberto',
    aberto: 'aberto',
    pendentes: 'aberto',
    analisando: 'em_analise',
    'em análise': 'em_analise',
    analise: 'em_analise',
    resolvidos: 'resolvido',
    resolvido: 'resolvido'
  };

  if (comando in filtrosComandos) {
    colaborador.tempProblemaFiltroStatus = filtrosComandos[comando];
    await colaborador.save();
    return await listarProblemasDisponiveis(colaborador, '');
  }

  if (['todos', 'sem filtro', 'limpar filtros', 'limpar filtro'].includes(comando)) {
    colaborador.tempProblemaFiltroStatus = undefined;
    await colaborador.save();
    return await listarProblemasDisponiveis(colaborador, '');
  }

  const indiceSelecionado = parseInt(comando, 10) - 1;
  if (!Number.isNaN(indiceSelecionado) && colaborador.tempProblemasIds) {
    if (indiceSelecionado >= 0 && indiceSelecionado < colaborador.tempProblemasIds.length) {
      colaborador.tempProblemaSelecionadoId = colaborador.tempProblemasIds[indiceSelecionado];
      colaborador.etapaCadastro = 'gerenciando_problemas';
      await colaborador.save();
      return await detalharProblemaSelecionado(colaborador, false);
    }

    return {
      resposta: '⚠️ Número inválido. Digite um dos problemas listados ou "menu" para sair.',
      etapaNova: 'vendo_problemas'
    };
  }

  const filtroStatus = colaborador.tempProblemaFiltroStatus || null;
  const problemas = await listarProblemasPorObra(obraAtiva._id, filtroStatus);

  if (!problemas.length) {
    const notaFiltro = filtroStatus
      ? ' Não existem registros com esse filtro no momento. Digite "todos" para visualizar novamente.'
      : '';

    colaborador.tempProblemasIds = undefined;
    colaborador.etapaCadastro = 'vendo_problemas';
    await colaborador.save();

    return {
      resposta: `✅ Nenhum problema encontrado para a obra "${obraAtiva.nome}".${notaFiltro}`,
      etapaNova: 'vendo_problemas'
    };
  }

  let resposta = `📋 *Problemas reportados na obra "${obraAtiva.nome}"*\n`;
  if (filtroStatus) {
    resposta += `🎯 Filtro ativo: ${formatarStatus(filtroStatus)}\n`;
  }

  resposta += '\n';

  problemas.forEach((problema, index) => {
    const data = new Date(problema.createdAt).toLocaleDateString('pt-BR');
    const hora = new Date(problema.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    resposta += `${index + 1}. ${obterIconeStatus(problema.status)} ${problema.descricao.substring(0, 60)}${problema.descricao.length > 60 ? '...' : ''}\n`;
    resposta += `   📅 ${data} às ${hora}\n`;
  });

  resposta += '\nDigite o número do problema para ver detalhes.';
  resposta += '\nUse "abertos", "em análise" ou "resolvidos" para filtrar.';
  resposta += '\nDigite "menu" para voltar ao início.';

  colaborador.tempProblemasIds = problemas.map(p => p._id.toString());
  colaborador.subEstadoProblema = 'detalhar';
  colaborador.etapaCadastro = 'vendo_problemas';
  await colaborador.save();

  return {
    resposta,
    etapaNova: 'vendo_problemas'
  };
}

async function gerenciarProblemaSelecionado(colaborador, comando) {
  if (!colaborador.tempProblemaSelecionadoId) {
    colaborador.etapaCadastro = 'vendo_problemas';
    await colaborador.save();
    return await listarProblemasDisponiveis(colaborador, '');
  }

  if (['menu', 'sair'].includes(comando)) {
    colaborador.tempProblemaSelecionadoId = undefined;
    colaborador.tempProblemasIds = undefined;
    colaborador.subEstadoProblema = undefined;
    colaborador.etapaCadastro = 'menu';
    await colaborador.save();

    return {
      resposta: '🔙 Voltando ao menu principal...',
      etapaNova: 'menu'
    };
  }

  if (['0', 'voltar', 'lista'].includes(comando)) {
    colaborador.tempProblemaSelecionadoId = undefined;
    colaborador.etapaCadastro = 'vendo_problemas';
    await colaborador.save();
    return await listarProblemasDisponiveis(colaborador, '');
  }

  if (['historico', 'histórico', '3'].includes(comando)) {
    return await detalharProblemaSelecionado(colaborador, true);
  }

  if (['atualizar', '4', 'status', 'detalhes'].includes(comando)) {
    return await detalharProblemaSelecionado(colaborador, false);
  }

  if (['resolver', '1', 'resolvido'].includes(comando)) {
    await atualizarStatusProblema(colaborador.tempProblemaSelecionadoId, 'resolvido', {
      autor: colaborador.nome || 'Equipe de campo',
      mensagem: 'Problema marcado como resolvido via StartIA.'
    });

    return await detalharProblemaSelecionado(colaborador, false, '✅ Problema marcado como resolvido.');
  }

  if (['reabrir', 'reaberto', '2', 'abrir'].includes(comando)) {
    await atualizarStatusProblema(colaborador.tempProblemaSelecionadoId, 'aberto', {
      autor: colaborador.nome || 'Equipe de campo',
      mensagem: 'Problema reaberto para acompanhamento.'
    });

    return await detalharProblemaSelecionado(colaborador, false, '🔄 Problema reaberto para acompanhamento.');
  }

  return await detalharProblemaSelecionado(colaborador, false, '⚠️ Comando não reconhecido. Utilize as opções listadas.');
}

async function detalharProblemaSelecionado(colaborador, mostrarHistoricoCompleto = false, aviso = '') {
  const problemaId = colaborador.tempProblemaSelecionadoId;
  const problema = await obterProblema(problemaId);

  if (!problema) {
    colaborador.tempProblemaSelecionadoId = undefined;
    colaborador.etapaCadastro = 'vendo_problemas';
    await colaborador.save();

    return {
      resposta: '❌ Problema não encontrado. Voltando para a lista.',
      etapaNova: 'vendo_problemas'
    };
  }

  const respostasEscritorio = await listarRespostasProblema(problemaId);
  const historico = await listarHistoricoProblema(problemaId);

  let resposta = `🔍 *Detalhes do problema*

${problema.descricao}\n`;

  if (aviso) {
    resposta = `${aviso}\n\n${resposta}`;
  }

  const data = new Date(problema.createdAt).toLocaleString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  resposta += `📅 Reportado em: ${data}\n`;
  resposta += `👷 Relator: ${problema.relator?.nome || problema.relator?.telefone || 'Colaborador'}\n`;
  resposta += `🏗️ Obra: ${problema.obra?.nome || 'Não informada'}\n`;
  if (problema.tarefa) {
    resposta += `📋 Tarefa: ${problema.tarefa.titulo || problema.tarefa}\n`;
  }
  resposta += `📊 Status atual: ${formatarStatus(problema.status)}\n`;

  if (respostasEscritorio.length > 0) {
    resposta += '\n🏢 *Respostas do escritório:*\n';
    respostasEscritorio.slice(0, mostrarHistoricoCompleto ? respostasEscritorio.length : 2).forEach(respostaEscritorio => {
      const dataResposta = new Date(respostaEscritorio.criadoEm).toLocaleString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      resposta += `${obterIconeStatus(respostaEscritorio.status)} ${respostaEscritorio.mensagem}\n`;
      resposta += `   ✉️ ${respostaEscritorio.autor || 'Escritório'} • ${dataResposta}\n`;
    });

    if (!mostrarHistoricoCompleto && respostasEscritorio.length > 2) {
      resposta += '   ... digite "historico" para ver todas as respostas.\n';
    }
  } else {
    resposta += '\n🏢 Nenhuma resposta do escritório registrada até agora.\n';
  }

  const historicoExibicao = mostrarHistoricoCompleto ? historico : historico.slice(-3);
  if (historicoExibicao.length > 0) {
    resposta += '\n🕒 *Histórico de movimentações:*\n';
    historicoExibicao.forEach(item => {
      const dataEvento = new Date(item.criadoEm).toLocaleString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      resposta += `${obterIconeStatus(item.status || item.tipo)} ${item.mensagem || item.tipo}\n`;
      if (item.autor) {
        resposta += `   👤 ${item.autor} • ${dataEvento}\n`;
      } else {
        resposta += `   ${dataEvento}\n`;
      }
    });

    if (!mostrarHistoricoCompleto && historico.length > historicoExibicao.length) {
      resposta += '   ... digite "historico" para expandir.\n';
    }
  }

  if (problema.fotoUrl) {
    resposta += `\n📸 Foto anexada: ${problema.fotoUrl}\n`;
  }

  resposta += '\n🎯 *Opções:*\n';
  resposta += '1️⃣ Marcar como resolvido\n';
  resposta += '2️⃣ Reabrir problema\n';
  resposta += '3️⃣ Ver histórico completo\n';
  resposta += '4️⃣ Atualizar informações\n';
  resposta += '0️⃣ Voltar para a lista\n';
  resposta += 'Digite "menu" para voltar ao início.';

  colaborador.etapaCadastro = 'gerenciando_problemas';
  colaborador.subEstadoProblema = mostrarHistoricoCompleto ? 'historico' : 'detalhar';
  await colaborador.save();

  return {
    resposta,
    etapaNova: 'gerenciando_problemas'
  };
}

function formatarStatus(status) {
  switch (status) {
    case 'aberto':
      return '🔴 Aberto';
    case 'em_analise':
      return '🟡 Em análise';
    case 'resolvido':
      return '🟢 Resolvido';
    default:
      return '⚪️ Em atualização';
  }
}

function obterIconeStatus(status) {
  switch (status) {
    case 'aberto':
      return '🔴';
    case 'em_analise':
      return '🟡';
    case 'resolvido':
      return '🟢';
    default:
      return 'ℹ️';
  }
}
