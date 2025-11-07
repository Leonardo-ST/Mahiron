const { ref, set } = require('firebase/database');
const database = require('../database/database');
const { PermissionFlagsBits } = require('discord.js');

module.exports = {
    name: 'setwebhook',
    description: 'Cria e salva uma webhook no banco de dados de forma interativa',
    /**
     * Cria e salva uma webhook no banco de dados através de um processo interativo
     * @param {import('discord.js').Message} message - A mensagem que acionou o comando
     * @param {string[]} args - Argumentos passados com o comando
     * @param {import('discord.js').Client} client - O cliente do Discord
     * @returns {Promise<void>}
     */
    async execute(message, args, client) {
        // Verifica permissões
        if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
            return message.reply('**❌・Você não possui permissão para usar este comando!**');
        }

        const filter = (m) => m.author.id === message.author.id;
        const collectorOptions = { max: 1, time: 60_000 };

        try {
            await message.reply('**📝・Qual será o nome da webhook?**');
            const nameCollected = await message.channel.awaitMessages({ filter, ...collectorOptions });
            const name = nameCollected.first()?.content.trim();

            if (!name) {
                return message.reply('**⚠️・Nome inválido, operação cancelada!**');
            }

            await message.reply('**🔗・Agora envie o link da webhook (copie do Discord)**');
            const urlCollected = await message.channel.awaitMessages({ filter, ...collectorOptions });

            // Pega o objeto da mensagem que contém o link
            const urlMessage = urlCollected.first();
            const url = urlMessage?.content.trim();

            if (!url) {
                return message.reply('**⚠️・Nenhum link recebido, operação cancelada!**');
            }

            // Tenta apagar a mensagem do usuário que contém o link
            try {
                if (urlMessage && urlMessage.deletable) {
                    await urlMessage.delete();
                }
            } catch (deleteErr) {
                console.error("Não foi possível apagar a mensagem do link:", deleteErr);
                // Não é necessário parar o comando, apenas registra o erro
            }

            // Extrai ID e token
            const match = url.match(/discord\.com\/api\/webhooks\/(\d+)\/([\w-]+)/);
            if (!match) {
                return message.reply('**❌・URL de webhook inválida!**');
            }

            const [, id, token] = match;

            // Salva no Firebase
            const dbRef = ref(database, `webhooks/${name}`);
            await set(dbRef, { id, token });

            return message.reply(`**✅・Webhook ${name} salva com sucesso!**`);
        } catch (err) {
             // Verifica se o erro foi de tempo esgotado do coletor
            if (err.code === 'CollectionError' || err.message.includes('time')) {
                return message.reply('**⏰・Tempo esgotado, operação cancelada!**');
            }
            console.error('Erro ao salvar webhook:', err);
            return message.reply('**⚙️・Ocorreu um erro ao coletar as mensagens!**');
        }
    },
};