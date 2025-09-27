// src/ia/fsm/tarefa/estadoExcluindoTarefa.js

const Tarefa = require('../../../domains/tarefa/tarefa.model');
const Problema = require('../../../domains/problema/problema.model');

module.exports = async function estadoExcluindoTarefa(colaborador, mensagem = '') {
  if (!colaborador.tempTarefaSelecionadaId) {
    return {
      resposta: '❌ Nenhuma tarefa selecionada para exclusão. Voltando ao menu.',
      etapaNova: 'menu'
    };
  }

  const tarefa = await Tarefa.findById(colaborador.tempTarefaSelecionadaId)
    .populate('obra', 'nome');

  if (!tarefa) {
    colaborador.tempTarefaSelecionadaId = undefined;
    await colaborador.save();

    return {
      resposta: '❌ Essa tarefa já foi removida. Voltando para a lista.',
      etapaNova: 'ver_tarefas'
    };
  }

  const comando = (mensagem || '').trim().toLowerCase();

  if (!colaborador.subEstado || colaborador.subEstado !== 'excluindo_tarefa_confirmacao') {
    colaborador.subEstado = 'excluindo_tarefa_confirmacao';
    await colaborador.save();

    return {
      resposta: montarMensagemConfirmacao(tarefa),
      etapaNova: 'excluindo_tarefa'
    };
  }

  if (['0', 'menu'].includes(comando)) {
    colaborador.subEstado = undefined;
    colaborador.etapaCadastro = 'menu';
    await colaborador.save();

    return {
      resposta: '🔙 Voltando ao menu principal...',
      etapaNova: 'menu'
    };
  }

  if (['voltar', 'cancelar', 'nao', 'não'].includes(comando)) {
    colaborador.subEstado = undefined;
    colaborador.etapaCadastro = 'gerenciando_tarefa_ativa';
    colaborador.tempOperacaoTarefa = undefined;
    await colaborador.save();

    return {
      resposta: '✅ Exclusão cancelada. Voltando para a tarefa.',
      etapaNova: 'gerenciando_tarefa_ativa'
    };
  }

  if (['sim', 'confirmar', 'excluir', 'deletar', '1'].includes(comando)) {
    const problemasVinculados = await Problema.countDocuments({ tarefa: tarefa._id });

    await Problema.updateMany(
      { tarefa: tarefa._id },
      {
        $unset: { tarefa: '' },
        $push: {
          historico: {
            tipo: 'anotacao',
            autor: colaborador.nome || 'Equipe de campo',
            mensagem: 'Tarefa vinculada foi removida pela equipe de campo.',
            status: 'aberto',
            criadoEm: new Date()
          }
        }
      }
    );

    await Tarefa.findByIdAndDelete(tarefa._id);

    colaborador.subEstado = undefined;
    colaborador.tempTarefaSelecionadaId = undefined;
    colaborador.tempOperacaoTarefa = undefined;
    colaborador.etapaCadastro = 'ver_tarefas';
    await colaborador.save();

    const observacaoProblemas = problemasVinculados
      ? `\n⚠️ ${problemasVinculados} problema(s) foram mantidos para registro.`
      : '';

    return {
      resposta: `🗑️ *TAREFA REMOVIDA*

${tarefa.titulo}
${tarefa.unidade ? `🏠 Unidade: ${tarefa.unidade}\n` : ''}${tarefa.andar !== undefined ? `🏢 Andar: ${tarefa.andar}\n` : ''}A tarefa foi excluída.${observacaoProblemas}

Digite "todas" ou "minhas" para atualizar a lista de tarefas.`,
      etapaNova: 'ver_tarefas'
    };
  }

  return {
    resposta: `❓ Não entendi sua resposta.

${montarMensagemConfirmacao(tarefa)}`,
    etapaNova: 'excluindo_tarefa'
  };
};

function montarMensagemConfirmacao(tarefa) {
  const detalhes = [];
  detalhes.push(`📋 ${tarefa.titulo}`);
  if (tarefa.unidade) detalhes.push(`🏠 Unidade: ${tarefa.unidade}`);
  if (tarefa.andar !== undefined && tarefa.andar !== null) detalhes.push(`🏢 Andar: ${tarefa.andar}`);
  if (tarefa.fase) detalhes.push(`🔧 Fase: ${tarefa.fase}`);

  return `🗑️ *CONFIRMAR EXCLUSÃO*

${detalhes.join('\n')}

Tem certeza que deseja excluir esta tarefa?
1️⃣ Sim, excluir tarefa
2️⃣ Não, manter tarefa (ou digite "voltar")

⚠️ Problemas vinculados continuarão registrados no histórico da obra.`;
}
