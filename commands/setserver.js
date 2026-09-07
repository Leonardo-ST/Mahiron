// Importe o 'set' ao invés (ou além) do 'push' e 'update'
const { ref, get, set } = require('firebase/database'); 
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
            const serverRef = ref(database, `servers/${message.guild.id}`);
            const serverData = {
                id: message.guild.id,
                name: message.guild.name,
                ownerId: message.guild.ownerId,
                createdAt: message.guild.createdAt.toISOString(),
            };

            // -------- AQUI ESTÁ A MUDANÇA --------
            // Troque 'push' por 'set'
            await set(serverRef, serverData); 
            // -------------------------------------

            message.reply('Servidor salvo com sucesso!');
        } catch (error) {
            console.error('Erro ao salvar o servidor no banco de dados:', error);
            message.reply('Ocorreu um erro ao salvar o servidor no banco de dados.');
        }
    }
}