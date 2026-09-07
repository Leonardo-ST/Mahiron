const database = require('../database/database');
const { webhookDocument } = require('../database/paths');
const { WebhookClient, EmbedBuilder, Colors, PermissionFlagsBits } = require("discord.js");

// --- NOVOS ERROS CUSTOMIZADOS ---
// Usamos erros para controlar o fluxo do loop principal
class UserCancelledError extends Error {
  constructor(message = "CanceladoPeloUsuario") {
    super(message);
    this.name = "UserCancelledError";
  }
}
class UserGoBackError extends Error {
  constructor() {
    super("Voltar");
    this.name = "UserGoBackError";
  }
}
class UserTimeoutError extends Error {
  constructor() {
    super("TempoEsgotado");
    this.name = "UserTimeoutError";
  }
}

// --- FUNÇÃO 'ASK' UNIFICADA (COM CORREÇÃO PARA ANEXOS) ---
/**
 * Faz uma pergunta e aguarda uma resposta, tratando 'cancelar' e 'voltar'.
 * @param {import('discord.js').Message} botMessage - A mensagem do bot a ser editada.
 * @param {import('discord.js').CollectorFilter} filter - O filtro do coletor.
 * @param {object} collectorOptions - Opções do coletor.
 * @param {string} question - O texto da pergunta.
 * @param {object} options - Opções adicionais.
 * @param {import('discord.js').EmbedBuilder[]} [options.embeds] - Embeds para anexar.
 * @param {boolean} [options.optional] - Se a resposta é opcional (`pular`).
 * @param {boolean} [options.isImage] - Se deve procurar por imagem (link/anexo).
 * @param {string} [options.lastAnswer] - A resposta anterior (para mostrar ao usuário).
 * @returns {Promise<string|null>} O conteúdo da resposta.
 * @throws {UserCancelledError|UserGoBackError|UserTimeoutError}
 */
const ask = async (botMessage, filter, collectorOptions, question, options = {}) => {
  const { embeds = [], optional = false, isImage = false, lastAnswer = null } = options;

  let prompt = question;
  if (lastAnswer) {
    prompt += `\n*(Sua última resposta foi: \`${String(lastAnswer).substring(0, 70)}...\`)*`;
  }
  
  await botMessage.edit({ content: prompt, embeds });

  let collected;
  try {
    collected = await botMessage.channel.awaitMessages({ filter, ...collectorOptions, time: 180_000 }); 
  } catch (err) {
    throw new UserTimeoutError();
  }

  const userReply = collected.first();
  if (!userReply) throw new UserTimeoutError();

  const content = userReply.content?.trim();

  // --- CONTROLE DE FLUXO ---
  if (content?.toLowerCase() === 'cancelar') {
    if (userReply.deletable) await userReply.delete().catch(() => {});
    throw new UserCancelledError();
  }
  if (content?.toLowerCase() === 'voltar') {
    if (userReply.deletable) await userReply.delete().catch(() => {});
    throw new UserGoBackError();
  }
  
  const skipWords = ['pular', 'skip'];

  // Variável para armazenar o resultado da imagem/texto
  let result = null;
  let shouldDeleteUserReply = true; // Flag para decidir se apaga a mensagem do usuário

  // Lógica de Imagem
  if (isImage) {
    const attachment = userReply.attachments.first();
    if (attachment?.contentType?.startsWith('image/')) {
      result = attachment.url;
      shouldDeleteUserReply = false; // NÃO apaga a mensagem se for um anexo que estamos usando
    } else if (content?.startsWith('http://') || content?.startsWith('https://')) {
      result = content;
    } else if (!content || skipWords.includes(content.toLowerCase())) {
      result = null; // Usuário pulou
    } else {
      result = null; // Input inválido para imagem (trata como 'pular')
    }
  } else {
    // Lógica de Texto
    if (optional && (!content || skipWords.includes(content.toLowerCase()))) {
      result = null; // Usuário pulou
    } else if (!content && !optional) {
      await botMessage.edit({ content: "Esta resposta é obrigatória! Tente novamente.", embeds: [] });
       await new Promise(r => setTimeout(r, 2000));
       if (userReply.deletable) await userReply.delete().catch(() => {}); // Apaga o input inválido
       return ask(botMessage, filter, collectorOptions, question, options); 
    } else {
      result = content;
    }
  }
  
  // Apaga a mensagem do usuário APENAS se a flag permitir
  if (shouldDeleteUserReply && userReply.deletable) {
    await userReply.delete().catch(() => {});
  }
  
  return result;
};


// --- ESTRUTURA DO COMANDO ---
module.exports = {
  name: "sendwebhook",
  description: "Envia uma mensagem usando uma webhook salva (modo interativo com embed customizável).",
  /**
   * @param {import('discord.js').Message} message
   * @param {string[]} args
   * @param {import('discord.js').Client} client
   * @returns {Promise<void>}
   */
  async execute(message, args, client) {
    if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply("**Você não possui permissão para usar este comando!**");
    }

    const filter = (m) => m.author.id === message.author.id;
    const collectorOptions = { max: 1, time: 180_000 }; // 3 minutos

    let botMessage; // Mensagem do bot
    const data = {}; // Objeto para armazenar todas as respostas
    let webhook; // Cliente da webhook

    try {
      botMessage = await message.reply("**Iniciando...** \n*A qualquer momento, digite `cancelar` para parar ou `voltar` para a pergunta anterior.*");
      
      let step = 1; // Controla o passo atual

      while (step <= 11) { // 11 = passo final (Enviar)
        try {
          switch (step) {
            
            // 1️⃣ Nome da Webhook
            case 1: 
              data.name = await ask(botMessage, filter, collectorOptions,
                "**📦・Qual o nome da webhook que deseja usar?**", 
                { lastAnswer: data.name }
              );
              
              const dbRef = webhookDocument(database, data.name);
              const snap = await dbRef.get();
              const webhookData = snap.exists ? snap.data() : null;
              
              if (!webhookData) {
                await botMessage.edit("**Webhook não encontrada! Tente novamente.**");
                await new Promise(r => setTimeout(r, 2500));
                continue; 
              }
              
              webhook = new WebhookClient({ id: webhookData.id, token: webhookData.token });
              step++;
              break;
              
            // 2️⃣ Tipo (Mensagem ou Embed)
            case 2:
              data.type = await ask(botMessage, filter, collectorOptions,
                "**📝・Deseja enviar **mensagem normal** ou **embed customizada**? (`mensagem` / `embed`)**",
                { lastAnswer: data.type }
              );
              
              const type = data.type?.toLowerCase();
              if (type !== 'mensagem' && type !== 'embed') {
                 await botMessage.edit("**Tipo inválido!** Tente `mensagem` ou `embed`.");
                 await new Promise(r => setTimeout(r, 2500));
                 continue;
              }
              step++;
              break;
              
            // 3️⃣ Conteúdo (Se 'mensagem') ou Título (Se 'embed')
            case 3:
              if (data.type.toLowerCase() === 'mensagem') {
                data.content = await ask(botMessage, filter, collectorOptions,
                  "**💬・Digite a mensagem que deseja enviar:**",
                  { lastAnswer: data.content }
                );
                step = 9; // Pula para a etapa de Menção
              } else {
                data.title = await ask(botMessage, filter, collectorOptions,
                  "**🖊️・Envie o **título** da embed (ou `pular`/`skip`):**",
                  { optional: true, lastAnswer: data.title }
                );
                step++;
              }
              break;
              
            // 4️⃣ Descrição (só para embed)
            case 4:
              data.description = await ask(botMessage, filter, collectorOptions,
                "**📜・Envie a **descrição** da embed:**",
                { lastAnswer: data.description }
              );
              step++;
              break;
              
            // 5️⃣ Cor (só para embed)
            case 5:
              data.colorInput = await ask(botMessage, filter, collectorOptions,
                "**🎨・Envie a **cor** (ex: `#5865F2`, `Blue` ou `pular`/`skip`):**",
                { optional: true, lastAnswer: data.colorInput }
              );
              step++;
              break;

            // 6️⃣ Imagem (só para embed)
            case 6:
              data.image = await ask(botMessage, filter, collectorOptions,
                "**🖼️・Envie a **imagem principal** (link, anexo ou `pular`/`skip`):**",
                { isImage: true, lastAnswer: data.image }
              );
              step++;
              break;

            // 7️⃣ Thumbnail (só para embed)
            case 7:
              data.thumbnail = await ask(botMessage, filter, collectorOptions,
                "**🧩・Envie a **thumbnail** (link, anexo ou `pular`/`skip`):**",
                { isImage: true, lastAnswer: data.thumbnail }
              );
              step++;
              break;

            // 8️⃣ Rodapé e Autor (só para embed)
            case 8:
              data.footer = await ask(botMessage, filter, collectorOptions,
                "**🦶・Envie o **rodapé** (ou `pular`/`skip`):**",
                { optional: true, lastAnswer: data.footer }
              );
              data.author = await ask(botMessage, filter, collectorOptions,
                "**👤・Envie o **autor** da embed (ou `pular`/`skip`):**",
                { optional: true, lastAnswer: data.author }
              );
              step++; // Vai para o passo 9 (Menção)
              break;
              
            // 9️⃣ --- NOVO PASSO: MENÇÃO ---
            case 9:
              data.mention = await ask(botMessage, filter, collectorOptions,
                "**🔔・Deseja marcar um cargo ou usuário na mensagem?** (Envie a menção ou `pular`/`skip`):",
                { optional: true, lastAnswer: data.mention }
              );
              step++; // Vai para o passo 10 (Confirmação)
              break;

            // 🔟 Confirmação
            case 10:
              let confirmContent = "**🔍・Preview:** Deseja enviar? (`sim` / `não`)";
              let confirmEmbeds = [];
              
              if (data.type.toLowerCase() === 'mensagem') {
                confirmContent = `**🔍・Preview:**\n\n${data.content}\n\n---\nDeseja enviar? (\`sim\` / \`não\`)`;
              } else {
                const embed = new EmbedBuilder();
                if (data.title) embed.setTitle(data.title);
                if (data.description) embed.setDescription(data.description);
                const color = data.colorInput ? data.colorInput : "Purple";
                embed.setColor(Colors[color.charAt(0).toUpperCase() + color.slice(1).toLowerCase()] || color);
                if (data.image) embed.setImage(data.image);
                if (data.thumbnail) embed.setThumbnail(data.thumbnail);
                if (data.footer) embed.setFooter({ text: data.footer });
                if (data.author) embed.setAuthor({ name: data.author });
                confirmEmbeds.push(embed);
              }

              // Adiciona a menção ao preview
              if (data.mention) {
                confirmContent = `**Menção:** ${data.mention}\n\n` + confirmContent;
              }
              
              const confirm = await ask(botMessage, filter, collectorOptions, confirmContent, { embeds: confirmEmbeds });
              
              if (confirm?.toLowerCase() !== 'sim') {
                throw new UserCancelledError("EnvioCanceladoPeloUsuario"); 
              }
              step++; // Vai para o passo 11 (Enviar)
              break;

            // 1️⃣1️⃣ Envio
            case 11:
              const sendOptions = {};

              if (data.type.toLowerCase() === 'mensagem') {
                 sendOptions.content = data.content;
                 if (data.mention) {
                   // Adiciona a menção acima da mensagem
                   sendOptions.content = `${data.mention}\n\n${data.content}`;
                 }
              } else {
                 const embed = new EmbedBuilder();
                 if (data.title) embed.setTitle(data.title);
                 if (data.description) embed.setDescription(data.description);
                 const color = data.colorInput ? data.colorInput : "Purple";
                 embed.setColor(Colors[color.charAt(0).toUpperCase() + color.slice(1).toLowerCase()] || color);
                 if (data.image) embed.setImage(data.image);
                 if (data.thumbnail) embed.setThumbnail(data.thumbnail);
                 if (data.footer) embed.setFooter({ text: data.footer });
                 if (data.author) embed.setAuthor({ name: data.author });
                 
                 sendOptions.embeds = [embed];
                 if (data.mention) {
                   // Adiciona a menção (ela aparecerá acima da embed)
                   sendOptions.content = data.mention;
                 }
              }
              
              await webhook.send(sendOptions);
              await botMessage.edit({ content: `**✅・Enviado com sucesso pela webhook ${data.name}!**`, embeds: [] });
              return;

          } // fim do switch
        
        } catch (err) {
            // Este catch é DENTRO do 'while'
            if (err instanceof UserGoBackError) {
              if (step > 1) {
                // Lógica de "voltar" atualizada
                if (step === 10 && data.type.toLowerCase() === 'mensagem') {
                   step = 9; // Volta da Confirmação (10) para Menção (9)
                } else if (step === 9 && data.type.toLowerCase() === 'mensagem') {
                   step = 3; // Volta da Menção (9) para Conteúdo (3)
                } else if (step === 8) {
                   step = 7; // Volta do Autor/Footer (8) para Thumbnail (7)
                } else {
                   step--; // Padrão: volta 1 passo
                }
              }
              continue; 
            }
            throw err; // Joga 'UserCancelledError' ou 'UserTimeoutError' para o catch externo
        }
      } // fim do while

    } catch (err) {
      // Este catch é FORA do 'while'
      let errorMsg;
      
      if (err instanceof UserCancelledError) {
         errorMsg = err.message === "EnvioCanceladoPeloUsuario" ? '**Envio cancelado!**' : '**Operação cancelada!**';
      } else if (err instanceof UserTimeoutError) {
         errorMsg = '**Tempo esgotado!**';
      } else {
         console.error('Erro ao enviar webhook:', err);
         errorMsg = '**Ocorreu um erro inesperado!**';
      }
      
      if (botMessage) {
        await botMessage.edit({ content: errorMsg, embeds: [] }).catch(() => {});
      } else {
        await message.reply(errorMsg).catch(() => {});
      }
    }
  },
};
