const { ref, set, get, remove } = require('firebase/database');
const database = require('./database');
const colors = require('colors');

class TimedRole {
    // Canal único para logs de VIP 
    static LOG_CHANNEL = process.env.VIPS_CHANNEL_ID; // Substitua pelo ID do seu canal de logs

    /**
     * Adiciona um cargo temporário para um usuário
     * @param {string} userId - ID do usuário
     * @param {string} guildId - ID do servidor
     * @param {string} roleId - ID do cargo
     * @param {number} duration - Duração em milissegundos
     * @param {import('discord.js').Client} client - Cliente do Discord
     * @param {string} vipType - Tipo do VIP (vip1 ou vip2)
     */
    static async addTimedRole(userId, guildId, roleId, duration, client, vipType) {
        const expiresAt = Date.now() + duration;
        
        const timedRoleRef = ref(database, `servers/timedRoles/${guildId}/${userId}`);
        await set(timedRoleRef, {
            roleId: roleId,
            expiresAt: expiresAt,
            vipType: vipType.toLowerCase()
        });

        // Envia mensagem no canal de logs
        try {
            const guild = await client.guilds.fetch(guildId);
            const member = await guild.members.fetch(userId);
            const logChannel = guild.channels.cache.get(this.LOG_CHANNEL);

            if (logChannel) {
                const expiresDate = new Date(expiresAt).toLocaleString('pt-BR');
                await logChannel.send({
                    content: `**🎉・Novo ${vipType.toUpperCase()} adicionado!**\n` +
                            `**👤・Usuário:** <@${userId}>(${member.user.tag})\n` +
                            `**⏰・Expira em:** ${expiresDate}`
                });
            }
        } catch (err) {
            console.error(colors.red(`[TimedRole] Erro ao enviar mensagem de log: ${err}`));
        }
        
        console.log(colors.green(`[TimedRole] Cargo temporário adicionado para usuário ${userId}`));
    }

    /**
     * Verifica e remove cargos expirados
     * @param {import('discord.js').Client} client
     */
    static async checkExpiredRoles(client) {
        const timedRolesRef = ref(database, 'servers/timedRoles');
        const snapshot = await get(timedRolesRef);

        if (!snapshot.exists()) return;

        const now = Date.now();
        const data = snapshot.val();

        for (const guildId in data) {
            const guild = await client.guilds.fetch(guildId);
            if (!guild) continue;

            for (const userId in data[guildId]) {
                const roleData = data[guildId][userId];
                
                if (roleData.expiresAt <= now) {
                    try {
                        const member = await guild.members.fetch(userId);
                        if (member) {
                            await member.roles.remove(roleData.roleId);

                            // Envia mensagem no canal de logs
                            const logChannel = guild.channels.cache.get(this.LOG_CHANNEL);
                            if (logChannel) {
                                await logChannel.send({
                                    content: `**⚠️・VIP Expirado!**\n` +
                                            `**👤・Usuário:** <@${userId}>\n` +
                                            `**🏷️・Tipo:** ${roleData.vipType.toUpperCase()}`
                                });
                            }

                            console.log(colors.yellow(`[TimedRole] Cargo removido do usuário ${userId}`));
                        }
                        
                        // Remove do banco de dados
                        await remove(ref(database, `servers/timedRoles/${guildId}/${userId}`));
                    } catch (err) {
                        console.error(colors.red(`[TimedRole] Erro ao remover cargo: ${err}`));
                    }
                }
            }
        }
    }
}

module.exports = TimedRole;