const { ActivityType } = require('discord.js');
const colors = require('colors');
const TimedRole = require('../database/timedrole');

module.exports = {
    name: 'clientReady',
    once: true,
    async execute(client) {
        // Status do bot
        client.user.setPresence({
            activities: [{ name: "Onimai: I'm Now Your Sister!", type: ActivityType.Watching }],
            status: 'online',
        });
        
        console.log(colors.rainbow(`[Client] ${client.user.tag} está online.`));

        try {
            await client.music.init(client.user);
            console.log(colors.yellow('[Lavalink] Cliente inicializado; aguardando conexão com o node local.'));
        } catch (error) {
            console.error(colors.red('[Lavalink] Falha ao inicializar o cliente:'), error);
        }

        // Verifica cargos expirados a cada minuto
        setInterval(() => {
            void TimedRole.checkExpiredRoles(client).catch((error) => {
                console.error('[TimedRole] Falha ao verificar cargos expirados:', error);
            });
        }, 60000);
    }

}
