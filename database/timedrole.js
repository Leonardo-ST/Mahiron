const database = require('./database');
const { timedRoleDocument } = require('./paths');
const colors = require('colors');

class TimedRole {
    static LOG_CHANNEL = process.env.VIPS_CHANNEL_ID;

    static async addTimedRole(userId, guildId, roleId, duration, client, vipType) {
        const expiresAt = Date.now() + duration;

        await timedRoleDocument(database, guildId, userId).set({
            guildId,
            userId,
            roleId,
            expiresAt,
            vipType: vipType.toLowerCase()
        });

        try {
            const guild = await client.guilds.fetch(guildId);
            const member = await guild.members.fetch(userId);
            const logChannel = guild.channels.cache.get(this.LOG_CHANNEL);

            if (logChannel) {
                const expiresDate = new Date(expiresAt).toLocaleString('pt-BR');
                await logChannel.send({
                        content: `**Novo ${vipType.toUpperCase()} adicionado!**\n` +
                            `**Usuário:** <@${userId}>(${member.user.tag})\n` +
                            `**Expira em:** ${expiresDate}`
                });
            }
        } catch (err) {
            console.error(colors.red(`[TimedRole] Erro ao enviar mensagem de log: ${err}`));
        }

        console.log(colors.green(`[TimedRole] Cargo temporário adicionado para usuário ${userId}`));
    }

    static async checkExpiredRoles(client) {
        const now = Date.now();
        const snapshot = await database.collection('timedRoles')
            .where('expiresAt', '<=', now)
            .get();

        if (snapshot.empty) return;

        for (const document of snapshot.docs) {
            const roleData = document.data();
            const { guildId, userId } = roleData;

            try {
                const guild = await client.guilds.fetch(guildId);
                if (!guild) continue;

                const member = await guild.members.fetch(userId);
                if (member) {
                    await member.roles.remove(roleData.roleId);

                    const logChannel = guild.channels.cache.get(this.LOG_CHANNEL);
                    if (logChannel) {
                        await logChannel.send({
                                content: `**VIP Expirado!**\n` +
                                    `**Usuário:** <@${userId}>\n` +
                                    `**Tipo:** ${roleData.vipType.toUpperCase()}`
                        });
                    }

                    console.log(colors.yellow(`[TimedRole] Cargo removido do usuário ${userId}`));
                }

                await document.ref.delete();
            } catch (err) {
                console.error(colors.red(`[TimedRole] Erro ao remover cargo: ${err}`));
            }
        }
    }
}

module.exports = TimedRole;
