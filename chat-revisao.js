/* ============================================================================
   chat-revisao.js — Assistente Pedagógico SESI / Chat com IA (Etapa 7)
   Revisão, crítica pedagógica e refinamento do plano de aula ou projeto.
   ============================================================================ */
(function (global) {
  'use strict';

  function safeEscape(str) {
    if (typeof global.escapeHtml === 'function') return global.escapeHtml(str);
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function safeEl(html) {
    if (typeof global.el === 'function') return global.el(html);
    var tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    return tpl.content.firstElementChild;
  }

  function safeToast(msg, type) {
    if (typeof global.showToast === 'function') {
      global.showToast(msg, type);
    } else {
      alert(msg);
    }
  }

  function formatarMensagemIA(texto) {
    if (!texto) return '';
    var h = safeEscape(texto);
    // Bold
    h = h.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    // Italic
    h = h.replace(/\*(.*?)\*/g, '<em>$1</em>');
    // Inline code
    h = h.replace(/`([^`]+)`/g, '<code style="background:var(--surface-alt);padding:1px 5px;border-radius:4px;font-family:var(--font-mono);font-size:.85em;">$1</code>');
    // Lists
    h = h.replace(/^\s*[-*•]\s+(.*)$/gm, '<li style="margin-left:18px;list-style-type:disc;">$1</li>');
    h = h.replace(/(<li style="margin-left:18px;list-style-type:disc;">.*<\/li>\n?)+/g, '<ul style="margin:6px 0 10px;padding-left:4px;">$&</ul>');
    // Paragraphs
    return h.split('\n\n').map(function (p) {
      p = p.trim();
      if (!p) return '';
      if (p.indexOf('<ul') === 0 || p.indexOf('<ol') === 0) return p;
      return '<p style="margin:0 0 8px;line-height:1.55;">' + p.replace(/\n/g, '<br/>') + '</p>';
    }).filter(Boolean).join('');
  }

  async function callGeminiChat(opts) {
    var messages = opts.messages;
    var temperature = opts.temperature !== undefined ? opts.temperature : 0.5;
    var maxTokens = opts.maxTokens || 1800;

    var key = localStorage.getItem('gemini_api_key') || global.GEMINI_API_KEY || '';
    if (!key) {
      throw new Error('Configure sua chave da Gemini em Config → Chave da API antes de usar a IA.');
    }

    if (typeof global.incrementAiUsage === 'function') {
      var usage = global.incrementAiUsage();
      var maxCalls = global.MAX_AI_CALLS_PER_DAY || 50;
      if (usage && usage.count > maxCalls) {
        throw new Error('Limite diário de ' + maxCalls + ' chamadas à IA atingido. Tente novamente amanhã.');
      }
    }

    var model = localStorage.getItem('gemini_model') || global.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    var response = await fetch('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key
      },
      body: JSON.stringify({
        model: model,
        temperature: temperature,
        max_tokens: maxTokens,
        messages: messages
      })
    });

    if (!response.ok) {
      var errBody = await response.json().catch(function () { return null; });
      throw new Error((errBody && errBody.error && errBody.error.message) || ('Erro na chamada à IA (HTTP ' + response.status + ').'));
    }

    var data = await response.json();
    return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
  }

  function resumirPlanoParaIA(plano) {
    if (!plano) return 'Nenhum plano carregado.';
    var isProjeto = plano.modo === 'projeto';
    var ident = plano.identificacao || {};
    var habs = plano.habilidades || [];

    var r = '=== DADOS GERAIS DO PLANO ===\n';
    r += 'Tipo: ' + (isProjeto ? 'Planejamento por Projetos' : 'Plano de Aula') + '\n';
    r += 'Componente / Disciplina: ' + (ident.disciplina || 'Não informado') + '\n';
    r += 'Professor: ' + (ident.professor || 'Não informado') + '\n';
    r += 'Ano / Série / Turma: ' + (ident.anoSerie || '') + ' ' + (ident.turma || '') + '\n';
    r += 'Unidade Educacional: ' + (ident.unidadeEducacional || 'Não informada') + '\n';
    if (ident.dataAula) r += 'Data Prevista: ' + ident.dataAula + '\n';
    if (ident.numeroAulas) r += 'Carga Horária: ' + ident.numeroAulas + ' aula(s) (' + (ident.tempoTotalMinutos || (ident.numeroAulas * (ident.minutosPorAula || 45))) + ' min)\n';
    if (ident.bimestre) r += 'Bimestre: ' + ident.bimestre + 'º Bimestre\n';
    if (ident.trimestre) r += 'Trimestre: ' + ident.trimestre + 'º Trimestre\n';

    r += '\n=== HABILIDADES BNCC/SESI SELECIONADAS ===\n';
    if (habs.length) {
      habs.forEach(function (h, idx) {
        r += '[' + (idx + 1) + '] Código: ' + h.codigo + ' | Área: ' + (h.area || '—') + ' | Componente/UC: ' + (h.componente || h.unidadeCurricular || '—') + '\nDescrição: ' + h.habilidade + '\n';
        if (h.competencia) r += 'Competência: ' + h.competencia + '\n';
        if (h.objetivosAprendizagem && h.objetivosAprendizagem.length) {
          r += 'Objetivos de Aprendizagem SESI: ' + h.objetivosAprendizagem.join('; ') + '\n';
        }
        if (h.conhecimentosTematicos) {
          r += 'Conexão Temática / Contexto: ' + h.conhecimentosTematicos + '\n';
        }
      });
    } else {
      r += 'Nenhuma habilidade selecionada.\n';
    }

    if (isProjeto) {
      var proj = plano.projeto || {};
      r += '\n=== ESTRUTURA DO PROJETO SESI ===\n';
      r += 'Problema Norteador: ' + (proj.problemaNorteador || '—') + '\n';
      r += 'Objetivos de Aprendizagem: ' + (proj.objetivosAprendizagem || '—') + '\n';
      r += 'Contextualização: ' + (proj.contextualizacao || '—') + '\n';
      r += 'Carga Horária: ' + (proj.cargaHoraria || '—') + ' aulas\n';

      if (proj.habilidadesSocioemocionais && proj.habilidadesSocioemocionais.length) {
        r += 'Habilidades Socioemocionais: ' + proj.habilidadesSocioemocionais.map(function (x) {
          return typeof x === 'string' ? x : ((x.id ? x.id + ' — ' : '') + x.nome);
        }).join('; ') + '\n';
      }
      if (proj.habilidadesEduTec && proj.habilidadesEduTec.length) {
        r += 'Educação Tecnológica: ' + proj.habilidadesEduTec.map(function (x) {
          return typeof x === 'string' ? x : (x.codigo + ' — ' + x.texto);
        }).join('; ') + '\n';
      }
      if (proj.etapas && proj.etapas.length) {
        r += '\nEtapas do Projeto (' + proj.etapas.length + '):\n';
        proj.etapas.forEach(function (et, i) {
          r += 'Etapa ' + (i + 1) + ' (' + (et.data || 'Data —') + '): ' + (et.descricao || '—') + ' | Resultado Esperado: ' + (et.resultadoEsperado || '—') + '\n';
        });
      }
      if (proj.avaliacaoProjeto) {
        r += '\nAvaliação do Projeto:\n';
        r += 'Objetivo: ' + (proj.avaliacaoProjeto.objetivoAvaliacao || '—') + '\n';
        r += 'Evidências: ' + (proj.avaliacaoProjeto.evidencias || '—') + '\n';
        r += 'Instrumentos: ' + ((proj.avaliacaoProjeto.instrumentos || []).join(', ') || '—') + '\n';
        r += 'Critérios: ' + (proj.avaliacaoProjeto.criterios || '—') + '\n';
      }
      if (proj.recursosPedagogicos) r += 'Recursos: ' + proj.recursosPedagogicos + '\n';
      if (proj.acessibilidadeInclusao) r += 'Acessibilidade / Inclusão: ' + proj.acessibilidadeInclusao + '\n';
    } else {
      habs.forEach(function (h) {
        var codigo = h.codigo;
        var obj = (plano.objetoConhecimentoPorHabilidade && plano.objetoConhecimentoPorHabilidade[codigo]) || {};
        var met = (plano.metodologiaPorHabilidade && plano.metodologiaPorHabilidade[codigo]) || {};
        var rub = (plano.avaliacao && plano.avaliacao.rubricasPorHabilidade && plano.avaliacao.rubricasPorHabilidade[codigo]) || {};

        r += '\n=== DETALHAMENTO DA HABILIDADE ' + codigo + ' ===\n';
        r += 'Título da Aula: ' + (met.tituloAula || '—') + '\n';
        r += 'Objeto de Conhecimento: ' + (obj.objetoConhecimento || '—') + '\n';
        r += 'Conteúdos: ' + (obj.conteudo || '—') + '\n';
        r += 'Contextualização: ' + (obj.contextualizacao || '—') + '\n';

        r += '\nMetodologia e Momentos:\n';
        if (met.momentoInicial && met.momentoInicial.descricao) {
          r += '• Abertura (' + (met.momentoInicial.duracao_minutos || 10) + ' min): ' + met.momentoInicial.descricao + '\n';
        }
        if (met.momentoDesenvolvimento && met.momentoDesenvolvimento.descricao) {
          r += '• Desenvolvimento (' + (met.momentoDesenvolvimento.duracao_minutos || 25) + ' min): ' + met.momentoDesenvolvimento.descricao + '\n';
        }
        if (met.momentoSistematizacao && met.momentoSistematizacao.descricao) {
          r += '• Sistematização / Consolidação (' + (met.momentoSistematizacao.duracao_minutos || 10) + ' min): ' + met.momentoSistematizacao.descricao + '\n';
        }
        if (met.metodologiasAtivas && met.metodologiasAtivas.length) {
          r += 'Metodologias Ativas: ' + met.metodologiasAtivas.join(', ') + '\n';
        }
        if (met.recursos && met.recursos.length) {
          r += 'Recursos Didáticos: ' + met.recursos.join(', ') + '\n';
        }
        if (met.tarefaCasa) {
          r += 'Tarefa de Casa: ' + met.tarefaCasa + '\n';
        }

        r += '\nAvaliação e Rubrica:\n';
        r += 'Objetivo de Aprendizagem: ' + (rub.objetivoAprendizagem || '—') + '\n';
        r += 'Evidência: ' + (rub.evidenciaAprendizagem || '—') + '\n';
        if (rub.criterio1 && rub.criterio1.descricao) r += 'Critério 1: ' + ((rub.criterio1.titulo ? rub.criterio1.titulo + ': ' : '') + rub.criterio1.descricao) + '\n';
        if (rub.criterio2 && rub.criterio2.descricao) r += 'Critério 2: ' + ((rub.criterio2.titulo ? rub.criterio2.titulo + ': ' : '') + rub.criterio2.descricao) + '\n';
        if (rub.conceitoA && rub.conceitoA.length) r += 'Conceito A: ' + rub.conceitoA.join('; ') + '\n';
        if (rub.conceitoB && rub.conceitoB.length) r += 'Conceito B: ' + rub.conceitoB.join('; ') + '\n';
        if (rub.conceitoC && rub.conceitoC.length) r += 'Conceito C: ' + rub.conceitoC.join('; ') + '\n';
      });

      if (plano.avaliacao && plano.avaliacao.instrumentos && plano.avaliacao.instrumentos.length) {
        r += '\nInstrumentos Avaliativos Gerais: ' + plano.avaliacao.instrumentos.join(', ') + '\n';
      }
    }

    return r;
  }

  function renderChatRevisaoPlano(parentContainer, plano) {
    if (!parentContainer) return;

    var chatExistente = parentContainer.querySelector('.chat-revisao-card');
    if (chatExistente) chatExistente.remove();

    var stateRef = (typeof global.state !== 'undefined') ? global.state : {};
    stateRef.chatRevisaoHistorico = stateRef.chatRevisaoHistorico || [];

    var chatCard = safeEl(
      '<div class="page-card chat-revisao-card" style="margin-top:24px;border:1px solid var(--border-strong);">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px;">' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            '<div style="width:36px;height:36px;border-radius:8px;background:linear-gradient(135deg, var(--sesi-blue), var(--sesi-teal));color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;">🤖</div>' +
            '<div>' +
              '<h3 style="margin:0;font-size:1.02rem;color:var(--ink);">Chat com IA — Revisão e Correção do Plano</h3>' +
              '<p style="margin:0;font-size:.78rem;color:var(--ink-muted);">Solicite correções pedagógicas, refinamento de metodologia, adequação de tempos ou novos critérios.</p>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary" id="btn-limpar-chat-revisao" style="font-size:.75rem;padding:5px 12px;">Limpar chat</button>' +
        '</div>' +

        '<div style="margin-bottom:10px;">' +
          '<div style="font-size:.72rem;font-weight:600;color:var(--ink-muted);margin-bottom:6px;text-transform:uppercase;letter-spacing:.05em;">Sugestões de revisão rápida:</div>' +
          '<div class="chat-sugestoes-chips" style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="chip-sugestao btn btn-ai" style="font-size:.74rem;padding:4px 10px;border-radius:99px;" data-prompt="Faça uma revisão pedagógica crítica do plano, destacando coerência entre habilidade, metodologia e avaliação.">🔍 Revisar coerência geral</button>' +
            '<button type="button" class="chip-sugestao btn btn-ai" style="font-size:.74rem;padding:4px 10px;border-radius:99px;" data-prompt="Como posso enriquecer o momento de desenvolvimento com metodologias ativas mais práticas e participativas?">🎯 Metodologias ativas</button>' +
            '<button type="button" class="chip-sugestao btn btn-ai" style="font-size:.74rem;padding:4px 10px;border-radius:99px;" data-prompt="Analise a distribuição de tempo entre Abertura, Desenvolvimento e Sistematização. O tempo está realista para esta carga horária?">⏱ Ajustar tempos da aula</button>' +
            '<button type="button" class="chip-sugestao btn btn-ai" style="font-size:.74rem;padding:4px 10px;border-radius:99px;" data-prompt="Revise a rubrica avaliativa e os critérios de aprendizagem. Proponha descritores mais claros e objetivos.">📊 Aprimorar avaliação</button>' +
            '<button type="button" class="chip-sugestao btn btn-ai" style="font-size:.74rem;padding:4px 10px;border-radius:99px;" data-prompt="Sugira estratégias de inclusão e adaptação para estudantes que necessitarem de apoio diferenciado.">💡 Inclusão e adaptação</button>' +
          '</div>' +
        '</div>' +

        '<div id="chat-revisao-historico" style="height:320px;max-height:460px;overflow-y:auto;background:var(--surface-alt);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px;display:flex;flex-direction:column;gap:12px;margin-bottom:12px;scroll-behavior:smooth;"></div>' +

        '<form id="form-chat-revisao" style="display:flex;gap:8px;align-items:flex-end;">' +
          '<textarea id="input-chat-revisao" class="textarea" rows="2" placeholder="Digite sua solicitação de ajuste (ex: \'Reescreva a abertura com uma pergunta disparadora instigante\')... [Pressione Enter para enviar]" style="flex:1;resize:none;min-height:48px;font-size:.85rem;padding:8px 12px;"></textarea>' +
          '<button type="submit" id="btn-enviar-chat-revisao" class="btn btn-primary" style="height:48px;padding:0 18px;display:flex;align-items:center;gap:6px;flex-shrink:0;">' +
            '<span>Enviar</span>' +
            '<span>➤</span>' +
          '</button>' +
        '</form>' +
      '</div>'
    );

    parentContainer.appendChild(chatCard);

    var historicoDiv = chatCard.querySelector('#chat-revisao-historico');
    var formChat = chatCard.querySelector('#form-chat-revisao');
    var inputChat = chatCard.querySelector('#input-chat-revisao');
    var btnEnviar = chatCard.querySelector('#btn-enviar-chat-revisao');
    var btnLimpar = chatCard.querySelector('#btn-limpar-chat-revisao');

    function renderizarMensagens() {
      historicoDiv.innerHTML = '';

      if (!stateRef.chatRevisaoHistorico.length) {
        var disc = (plano && plano.identificacao && plano.identificacao.disciplina) ? plano.identificacao.disciplina : 'seu componente';
        var turma = (plano && plano.identificacao && plano.identificacao.anoSerie) ? (' (' + plano.identificacao.anoSerie + ')') : '';
        stateRef.chatRevisaoHistorico.push({
          role: 'assistant',
          content: 'Olá, professor(a)! Já analisei todos os dados do seu planejamento para **' + disc + '**' + turma + '. Como posso ajudar a aprimorar ou corrigir o plano antes da exportação? Você pode clicar em uma das sugestões acima ou me pedir qualquer alteração específica.'
        });
      }

      stateRef.chatRevisaoHistorico.forEach(function (msg) {
        var isUser = msg.role === 'user';
        var bubble = safeEl(
          '<div style="display:flex;flex-direction:column;align-items:' + (isUser ? 'flex-end' : 'flex-start') + ';">' +
            '<div style="font-size:.7rem;font-weight:600;color:var(--ink-muted);margin-bottom:3px;margin-left:4px;margin-right:4px;">' +
              (isUser ? 'Você' : '🤖 Assistente Pedagógico SESI') +
            '</div>' +
            '<div style="background:' + (isUser ? 'var(--primary)' : 'var(--surface)') + ';color:' + (isUser ? '#ffffff' : 'var(--ink)') + ';border:' + (isUser ? 'none' : '1px solid var(--border)') + ';border-radius:' + (isUser ? '14px 14px 2px 14px' : '14px 14px 14px 2px') + ';padding:10px 14px;max-width:88%;font-size:.84rem;box-shadow:var(--shadow-sm);word-break:break-word;">' +
              (isUser ? safeEscape(msg.content).replace(/\n/g, '<br/>') : formatarMensagemIA(msg.content)) +
            '</div>' +
            (!isUser ? (
              '<button type="button" class="btn-copiar-resposta-ia" style="background:none;border:none;cursor:pointer;color:var(--ink-muted);font-size:.72rem;margin-top:3px;margin-left:6px;display:inline-flex;align-items:center;gap:4px;opacity:.8;" title="Copiar resposta">' +
                '📋 Copiar resposta' +
              '</button>'
            ) : '') +
          '</div>'
        );

        if (!isUser) {
          var btnCopiar = bubble.querySelector('.btn-copiar-resposta-ia');
          if (btnCopiar) {
            btnCopiar.addEventListener('click', async function () {
              try {
                await navigator.clipboard.writeText(msg.content);
                safeToast('Resposta copiada para a área de transferência.', 'success');
              } catch (e) {
                safeToast('Não foi possível copiar automaticamente.', 'info');
              }
            });
          }
        }

        historicoDiv.appendChild(bubble);
      });

      historicoDiv.scrollTop = historicoDiv.scrollHeight;
    }

    async function enviarMensagem(texto) {
      if (!texto || !texto.trim()) return;
      var msgUsuario = texto.trim();
      stateRef.chatRevisaoHistorico.push({ role: 'user', content: msgUsuario });
      renderizarMensagens();

      inputChat.value = '';
      inputChat.disabled = true;
      btnEnviar.disabled = true;

      var loadingElem = safeEl(
        '<div id="chat-revisao-loading" style="display:flex;align-items:center;gap:8px;font-size:.8rem;color:var(--ink-muted);padding:8px 12px;background:var(--surface);border:1px solid var(--border);border-radius:12px;align-self:flex-start;max-width:85%;">' +
          '<span class="spinner"></span> <span>Analisando planejamento e elaborando sugestões pedagógicas...</span>' +
        '</div>'
      );
      historicoDiv.appendChild(loadingElem);
      historicoDiv.scrollTop = historicoDiv.scrollHeight;

      try {
        var contextoPlano = resumirPlanoParaIA(plano);
        var systemPrompt = 'Você é o Assistente Pedagógico Especialista da Rede SESI (Serviço Social da Indústria - SC).\n' +
          'Sua missão é atuar como consultor pedagógico e orientar o professor a REVISAR, CORRIGIR e REFINAR este planejamento de aula ou projeto na etapa final de exportação.\n\n' +
          'DIRETRIZES PEDAGÓGICAS SESI:\n' +
          '1. Alinhamento Estrito: Verifique se a metodologia desenvolvida e as atividades propostas realmente mobilizam a(s) Habilidade(s) BNCC/SESI selecionadas e seus respectivos processos cognitivos (Taxonomia de Bloom).\n' +
          '2. Metodologias Ativas: Promova o protagonismo do estudante (estudo de caso, resolução de problemas, rotação por estações, sala de aula invertida, aprendizagem baseada em equipes).\n' +
          '3. Equilíbrio de Tempo: Abertura (10-15%), Desenvolvimento ativo (60-70%), Sistematização/Consolidação (15-20%).\n' +
          '4. Avaliação Formativa: Verifique se os instrumentos e critérios avaliativos medem a evidência de aprendizagem esperada.\n' +
          '5. Praticidade: Quando propor ajustes de redação (ex: nova abertura, novo problema norteador, novo critério avaliativo), FORNEÇA O TEXTO PRONTO, claro e objetivo para o professor poder copiar e utilizar imediatamente.\n' +
          '6. Linguagem: Responda em português (pt-BR) de forma educada, estimulante, estruturada e concisa com tópicos e negritos.\n\n' +
          'DADOS ATUAIS DO PLANO DESTE PROFESSOR:\n' + contextoPlano;

        var mensagensApi = [
          { role: 'system', content: systemPrompt }
        ];

        stateRef.chatRevisaoHistorico.forEach(function (m) {
          mensagensApi.push({
            role: m.role === 'user' ? 'user' : 'assistant',
            content: m.content
          });
        });

        var respostaTexto = await callGeminiChat({ messages: mensagensApi });
        loadingElem.remove();

        stateRef.chatRevisaoHistorico.push({
          role: 'assistant',
          content: respostaTexto || 'Desculpe, não consegui gerar uma resposta no momento.'
        });
        renderizarMensagens();
      } catch (err) {
        loadingElem.remove();
        safeToast(err.message || 'Erro ao consultar a IA.', 'danger');
        stateRef.chatRevisaoHistorico.push({
          role: 'assistant',
          content: '⚠️ Não foi possível obter resposta da IA: ' + (err.message || 'Erro inesperado') + '. Verifique se sua chave da API Gemini está configurada em "Config → Chave da API".'
        });
        renderizarMensagens();
      } finally {
        inputChat.disabled = false;
        btnEnviar.disabled = false;
        inputChat.focus();
      }
    }

    formChat.addEventListener('submit', function (e) {
      e.preventDefault();
      enviarMensagem(inputChat.value);
    });

    inputChat.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        enviarMensagem(inputChat.value);
      }
    });

    chatCard.querySelectorAll('.chip-sugestao').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var prompt = chip.getAttribute('data-prompt');
        if (prompt) enviarMensagem(prompt);
      });
    });

    btnLimpar.addEventListener('click', function () {
      stateRef.chatRevisaoHistorico = [];
      renderizarMensagens();
      safeToast('Conversa reiniciada.', 'info');
    });

    renderizarMensagens();
  }

  global.renderChatRevisaoPlano = renderChatRevisaoPlano;
  global.callGeminiChat = callGeminiChat;
  global.resumirPlanoParaIA = resumirPlanoParaIA;
  global.formatarMensagemIA = formatarMensagemIA;

})(typeof window !== 'undefined' ? window : this);
