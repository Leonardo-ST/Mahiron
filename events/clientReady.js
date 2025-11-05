const { ActivityType } = require('discord.js');
const colors = require('colors');
const TimedRole = require('../database/timedrole');

module.exports = {
    name: 'clientReady',
    once: true,
    execute(client) {
        // Status do bot
        client.user.setPresence({
            activities: [{ name: "Onimai: I'm Now Your Sister!", type: ActivityType.Watching }],
            status: 'online',
        });
        
        console.log(colors.rainbow(`[Client] ${client.user.tag} está online.`));

        // Verifica cargos expirados a cada minuto
        setInterval(() => {
            TimedRole.checkExpiredRoles(client);
        }, 60000);
    }

}
