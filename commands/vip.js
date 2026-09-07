const database = require('../database/database');
const { timedRoleDocument } = require('../database/paths');
const { EmbedBuilder } = require('discord.js');

module.exports = {
    name: 'vip',
    description: 'Verifica o tempo restante do VIP',
    async execute(message, args) {
        try {
            const userId = message.mentions.users.first()?.id || message.author.id;
            const guildId = message.guild.id;

            // Busca diretamente o documento do VIP no Firestore
            const timedRoleRef = timedRoleDocument(database, guildId, userId);
            const snapshot = await timedRoleRef.get();

            if (!snapshot.exists) {
                return message.reply('**Este usuário não possui VIP ativo!**');
            }

            const vipData = snapshot.data();
            const now = Date.now();
            const timeLeft = vipData.expiresAt - now;

            if (timeLeft <= 0) {
                return message.reply('**O VIP deste usuário já expirou!**');
            }

            // Calcula o tempo restante em dias, horas e minutos
            const days = Math.floor(timeLeft / (1000 * 60 * 60 * 24));
            const hours = Math.floor((timeLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const minutes = Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60));

            // Cria um embed com as informações
            const embed = new EmbedBuilder()
                .setColor('#FFD700')
                .setTitle('🌟 Status do VIP')
                .addFields(
                    { 
                        name: '👤 Usuário', 
                        value: `<@${userId}>`, 
                        inline: true 
                    },
                    { 
                        name: '🏷️ Tipo', 
                        value: vipData.vipType.toUpperCase(), 
                        inline: true 
                    },
                    { 
                        name: '⏰ Tempo Restante', 
                        value: `${days} dias, ${hours} horas e ${minutes} minutos`,
                        inline: false 
                    }
                )
                .setFooter({ 
                    text: 'Expira em: ' + new Date(vipData.expiresAt).toLocaleString('pt-BR') 
                });

            await message.reply({ embeds: [embed] });

        } catch (error) {
            console.error('Erro ao verificar tempo de VIP:', error);
            message.reply('**Ocorreu um erro ao verificar o tempo de VIP!**');
        }
    }
};
