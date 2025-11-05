const { PermissionFlagsBits } = require('discord.js');
const TimedRole = require('../database/timedrole');
const ms = require('ms');

module.exports = {
    name: 'darvip',
    description: 'Adiciona um cargo VIP temporário a um usuário',
    async execute(message, args, client) {
        // Verifica cargo necessário
        const REQUIRED_ROLE_ID = '1094990574194540684';
        if (!message.member.roles.cache.has(REQUIRED_ROLE_ID)) {
            return message.reply('**❌・Você não possui permissão para usar este comando!**');
        }

        // Verifica permissões
        if (!message.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return message.reply('**❌・Você não possui permissão para usar este comando!**');
        }

        // Tenta pegar o usuário por menção primeiro, se não houver, tenta por ID
        let target;
        if (message.mentions.members.first()) {
            target = message.mentions.members.first();
        } else {
            const id = args[0];
            if (!id) {
                return message.reply('**❌・Você precisa mencionar um usuário ou fornecer um ID!**');
            }
            try {
                target = await message.guild.members.fetch(id);
            } catch (error) {
                return message.reply('**❌・ID inválido ou usuário não encontrado!**');
            }
        }

        const vipType = args[1]?.toLowerCase();
        const duration = args[2];

        // IDs dos cargos VIP
        const VIP_ROLES = {
            'vip1': process.env.VIP1_ID,
            'vip2': process.env.VIP2_ID
        };

        // Verifica argumentos
        if (!target || !vipType || !duration || !VIP_ROLES[vipType]) {
            return message.reply('**❌・Use: (@user ou ID) <vip1/vip2> <duração>\nExemplos:\n`@usuario vip1 30d`\n`123456789 vip1 30d`**');
        }

        try {
            // Converte duração
            const durationMs = ms(duration);
            if (!durationMs) {
                return message.reply('**❌・Duração inválida! Use formato como: 1h, 1d, 7d, 30d**');
            }

            const roleId = VIP_ROLES[vipType];

            // Remove VIP antigo
            for (const oldRoleId of Object.values(VIP_ROLES)) {
                if (target.roles.cache.has(oldRoleId)) {
                    await target.roles.remove(oldRoleId);
                }
            }

            // Adiciona novo VIP
            await TimedRole.addTimedRole(
                target.id,
                message.guild.id,
                roleId,
                durationMs,
                client,
                vipType
            );
            
            await target.roles.add(roleId);

            const vipName = vipType.toUpperCase();
            message.reply(`**✅・Cargo ${vipName} adicionado a ${target.user.tag} por ${duration}**`);
        } catch (err) {
            console.error(err);
            message.reply('**❌・Ocorreu um erro ao adicionar o cargo temporário**');
        }
    }
};