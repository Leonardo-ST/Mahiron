const database = require('../database/database');

module.exports = {
    name: 'setserver',
    description: 'salva o servidor no banco de dados',

/**
 * @param {import('discord.js').Message} message - Mensagem que invocou o comando.
 * @param {string[]} args - Argumentos do comando.
 * @param {import('discord.js').Client} client - O objeto cliente do bot.
*/

    async execute(message, args, client) {
        try {
            const serverRef = database.collection('servers').doc(message.guild.id);
            const serverData = {
                id: message.guild.id,
                name: message.guild.name,
                ownerId: message.guild.ownerId,
                createdAt: message.guild.createdAt.toISOString(),
            };

            await serverRef.set(serverData);

            message.reply('Servidor salvo com sucesso!');
        } catch (error) {
            console.error('Erro ao salvar o servidor no banco de dados:', error);
            message.reply('Ocorreu um erro ao salvar o servidor no banco de dados.');
        }
    }
}
