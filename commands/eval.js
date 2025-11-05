const { ref, get, push, update } = require('firebase/database');
const database = require('../database/database');
const util = require('util'); // Importa o módulo util para inspeção de objetos

module.exports = {
    name: 'eval',
    description: 'Executa código JavaScript (somente para desenvolvedores)',
    /**
     * @param {import('discord.js').Message} message - Mensagem que invocou o comando.
     * @param {string[]} args - Argumentos do comando.
     * @param {import('discord.js').Client} client - O objeto cliente do bot.
     */
    // CORREÇÃO 1: Ordem dos parâmetros corrigida para message, args, client
    async execute(message, args, client) { 
        try {
            // --- INÍCIO DA VERIFICAÇÃO DE PERMISSÃO ---
        const authorId = message.author.id;
        const devRef = ref(database, `developers/iddiscord/${authorId}`);
        const snapshot = await get(devRef);

 // Se o snapshot NÃO existir, significa que o ID dele não está na lista.
      if (!snapshot.exists()) {
      return message.reply('**<:MahiroTired:1169228093244846181>・Ahm… desculpa, mas… você não tem permissão pra usar esse comando, tá?**');
       }


            // --- FIM DA VERIFICAÇÃO DE PERMISSÃO ---

            const code = args.join(' ');
            if (!code) {
                return await message.reply('Por favor, forneça o código para executar.');
            }

            let result = eval(code);
            
            // CORREÇÃO 2: Usa util.inspect para evitar o erro de referência circular
            let response = typeof result === 'string' 
                ? result 
                : util.inspect(result, { depth: 0, colors: false }); 
                // depth: 0 para uma representação concisa. Aumente para 1 ou 2 se precisar de mais detalhes.
            
            // Garante que o resultado não exceda o limite de caracteres do Discord
            if (response.length > 3900) {
                response = response.substring(0, 3900) + '... (saída truncada)';
            }

            message.reply(`**✅・Resultado**:\n\`\`\`js\n${response}\n\`\`\``);
        } catch (err) {
            await message.reply(`**❎・Erro**:\n\`\`\`js\n${err.message}\n\`\`\``);
        }
    }
}