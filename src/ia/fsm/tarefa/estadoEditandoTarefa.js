// src/ia/fsm/tarefa/estadoEditandoTarefa.js

const Tarefa = require('../../../domains/tarefa/tarefa.model');

module.exports = async function estadoEditandoTarefa(colaborador, mensagem = '') {
  if (!colaborador.tempTarefaSelecionadaId) {
    return {
      resposta: '❌ Nenhuma tarefa selecionada para edição. Voltando ao menu.',
      etapaNova: 'menu'
    };
  }

  const tarefa = await Tarefa.findById(colaborador.tempTarefaSelecionadaId);

  if (!tarefa) {
    colaborador.tempTarefaSelecionadaId = undefined;
    await colaborador.save();

    return {
      resposta: '❌ A tarefa escolhida não existe mais. Voltando para a lista.',
      etapaNova: 'ver_tarefas'
    };
  }

  const comando = (mensagem || '').trim();
  const comandoLower = comando.toLowerCase();

  if (['menu', '0'].includes(comandoLower)) {
    colaborador.subEstado = undefined;
    colaborador.etapaCadastro = 'menu';
    colaborador.tempOperacaoTarefa = undefined;
    await colaborador.save();

    return {
      resposta: '🔙 Voltando ao menu principal...',
      etapaNova: 'menu'
    };
  }

  if (['cancelar', 'voltar'].includes(comandoLower)) {
    colaborador.subEstado = undefined;
    colaborador.etapaCadastro = 'gerenciando_tarefa_ativa';
    colaborador.tempOperacaoTarefa = undefined;
    await colaborador.save();

    return {
      resposta: '🔙 Retornando para a gestão da tarefa atual.',
      etapaNova: 'gerenciando_tarefa_ativa'
    };
  }

  let subEstado = colaborador.subEstado;
  if (!subEstado || !subEstado.startsWith('editando_tarefa')) {
    subEstado = 'editando_tarefa_menu';
    colaborador.subEstado = subEstado;
    await colaborador.save();
  }

  switch (subEstado) {
    case 'editando_tarefa_menu':
      if (comando === '' || comandoLower === '__iniciar__') {
        return {
          resposta: montarResumoEdicao(tarefa),
          etapaNova: 'editando_tarefa'
        };
      }

      if (['1', 'titulo', 'título'].includes(comandoLower)) {
        colaborador.subEstado = 'editando_tarefa_titulo';
        await colaborador.save();
        return {
          resposta: '✏️ *Novo título da tarefa*\n\nDigite o novo título para a tarefa:',
          etapaNova: 'editando_tarefa'
        };
      }

      if (['2', 'descricao', 'descrição'].includes(comandoLower)) {
        colaborador.subEstado = 'editando_tarefa_descricao';
        await colaborador.save();
        return {
          resposta: '📝 *Nova descrição*\n\nEscreva a nova descrição da tarefa (ou digite "pular" para remover a descrição).',
          etapaNova: 'editando_tarefa'
        };
      }

      if (['3', 'unidade'].includes(comandoLower)) {
        colaborador.subEstado = 'editando_tarefa_unidade';
        await colaborador.save();
        return {
          resposta: '🏠 *Atualizar unidade*\n\nInforme a unidade/apartamento (ex: 201B).',
          etapaNova: 'editando_tarefa'
        };
      }

      if (['4', 'andar'].includes(comandoLower)) {
        colaborador.subEstado = 'editando_tarefa_andar';
        await colaborador.save();
        return {
          resposta: '🏢 *Atualizar andar*\n\nDigite o novo andar (apenas números) ou "remover" para limpar.',
          etapaNova: 'editando_tarefa'
        };
      }

      if (['5', 'fase'].includes(comandoLower)) {
        colaborador.subEstado = 'editando_tarefa_fase';
        await colaborador.save();
        return {
          resposta: '🔧 *Atualizar fase*\n\nQual é a fase desta tarefa? (Ex: acabamento, elétrica, hidráulica).',
          etapaNova: 'editando_tarefa'
        };
      }

      if (['6', 'prazo'].includes(comandoLower)) {
        colaborador.subEstado = 'editando_tarefa_prazo';
        await colaborador.save();
        return {
          resposta: '📅 *Atualizar prazo*\n\nInforme a nova data limite (ex: 25/03/2025) ou digite "remover" para deixar sem prazo.',
          etapaNova: 'editando_tarefa'
        };
      }

      return {
        resposta: `❓ Comando não reconhecido.\n\n${montarResumoEdicao(tarefa)}`,
        etapaNova: 'editando_tarefa'
      };

    case 'editando_tarefa_titulo':
      if (!comando) {
        return {
          resposta: '⚠️ Digite um título válido para a tarefa.',
          etapaNova: 'editando_tarefa'
        };
      }

      tarefa.titulo = comando;
      await tarefa.save();

      colaborador.subEstado = 'editando_tarefa_menu';
      await colaborador.save();

      return {
        resposta: `✅ Título atualizado para *${tarefa.titulo}*.\n\n${montarResumoEdicao(tarefa)}`,
        etapaNova: 'editando_tarefa'
      };

    case 'editando_tarefa_descricao':
      if (comandoLower === 'pular' || comandoLower === 'remover') {
        tarefa.descricao = undefined;
      } else {
        tarefa.descricao = comando;
      }
      await tarefa.save();

      colaborador.subEstado = 'editando_tarefa_menu';
      await colaborador.save();

      return {
        resposta: `✅ Descrição atualizada.\n\n${montarResumoEdicao(tarefa)}`,
        etapaNova: 'editando_tarefa'
      };

    case 'editando_tarefa_unidade':
      if (!comando) {
        return {
          resposta: '⚠️ Informe a unidade ou digite "remover" para limpar.',
          etapaNova: 'editando_tarefa'
        };
      }

      if (comandoLower === 'remover') {
        tarefa.unidade = undefined;
      } else {
        tarefa.unidade = comando.toUpperCase();
      }
      await tarefa.save();

      colaborador.subEstado = 'editando_tarefa_menu';
      await colaborador.save();

      return {
        resposta: `✅ Unidade atualizada.\n\n${montarResumoEdicao(tarefa)}`,
        etapaNova: 'editando_tarefa'
      };

    case 'editando_tarefa_andar':
      if (comandoLower === 'remover') {
        tarefa.andar = undefined;
      } else {
        const novoAndar = parseInt(comando, 10);
        if (Number.isNaN(novoAndar)) {
          return {
            resposta: '⚠️ Informe apenas números para o andar (ex: 1, 2, 3).',
            etapaNova: 'editando_tarefa'
          };
        }
        tarefa.andar = novoAndar;
      }

      await tarefa.save();
      colaborador.subEstado = 'editando_tarefa_menu';
      await colaborador.save();

      return {
        resposta: `✅ Andar atualizado.\n\n${montarResumoEdicao(tarefa)}`,
        etapaNova: 'editando_tarefa'
      };

    case 'editando_tarefa_fase':
      if (!comando) {
        return {
          resposta: '⚠️ Informe a fase desejada (ex: acabamentos, estrutura, limpeza).',
          etapaNova: 'editando_tarefa'
        };
      }

      if (comandoLower === 'remover') {
        tarefa.fase = undefined;
      } else {
        tarefa.fase = capitalizar(comandoLower);
      }
      await tarefa.save();

      colaborador.subEstado = 'editando_tarefa_menu';
      await colaborador.save();

      return {
        resposta: `✅ Fase atualizada.\n\n${montarResumoEdicao(tarefa)}`,
        etapaNova: 'editando_tarefa'
      };

    case 'editando_tarefa_prazo':
      if (comandoLower === 'remover') {
        tarefa.prazo = undefined;
      } else {
        const novaData = parseData(comando);
        if (!novaData) {
          return {
            resposta: '⚠️ Não entendi a data. Utilize formatos como 25/03/2025 ou 2025-03-25.',
            etapaNova: 'editando_tarefa'
          };
        }
        tarefa.prazo = novaData;
      }

      await tarefa.save();
      colaborador.subEstado = 'editando_tarefa_menu';
      await colaborador.save();

      return {
        resposta: `✅ Prazo atualizado.\n\n${montarResumoEdicao(tarefa)}`,
        etapaNova: 'editando_tarefa'
      };

    default:
      colaborador.subEstado = 'editando_tarefa_menu';
      await colaborador.save();
      return {
        resposta: montarResumoEdicao(tarefa),
        etapaNova: 'editando_tarefa'
      };
  }
};

function montarResumoEdicao(tarefa) {
  const detalhes = [];
  detalhes.push(`📋 *${tarefa.titulo}*`);
  if (tarefa.descricao) {
    detalhes.push(`📝 ${tarefa.descricao}`);
  }
  detalhes.push(`🏠 Unidade: ${tarefa.unidade || '—'}`);
  detalhes.push(`🏢 Andar: ${tarefa.andar ?? '—'}`);
  detalhes.push(`🔧 Fase: ${tarefa.fase || '—'}`);

  if (tarefa.prazo) {
    detalhes.push(`📅 Prazo: ${tarefa.prazo.toLocaleDateString('pt-BR')}`);
  } else {
    detalhes.push('📅 Prazo: —');
  }

  return `✏️ *EDIÇÃO DA TAREFA*\n\n${detalhes.join('\n')}\n\nEscolha o que deseja alterar:\n1️⃣ Título\n2️⃣ Descrição\n3️⃣ Unidade\n4️⃣ Andar\n5️⃣ Fase\n6️⃣ Prazo\n\nDigite o número ou o nome do campo.\nEscreva "voltar" para retornar ao gerenciamento da tarefa ou "menu" para sair.`;
}

function parseData(texto) {
  if (!texto) return null;
  const normalizado = texto.trim().toLowerCase();
  if (normalizado === 'hoje') return new Date();
  if (normalizado === 'amanhã' || normalizado === 'amanha') {
    const hoje = new Date();
    hoje.setDate(hoje.getDate() + 1);
    return hoje;
  }

  const formatoBR = normalizado.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (formatoBR) {
    const dia = parseInt(formatoBR[1], 10);
    const mes = parseInt(formatoBR[2], 10) - 1;
    let ano = parseInt(formatoBR[3], 10);
    if (ano < 100) {
      ano += 2000;
    }
    const data = new Date(ano, mes, dia, 12, 0, 0);
    if (!Number.isNaN(data.getTime())) {
      return data;
    }
  }

  const iso = new Date(texto);
  if (!Number.isNaN(iso.getTime())) {
    return iso;
  }

  return null;
}

function capitalizar(texto) {
  return texto
    .split(' ')
    .map(parte => parte.charAt(0).toUpperCase() + parte.slice(1))
    .join(' ');
}
