module.exports = {
    name: 'ping',
    description: 'Responde com pong e mostra o ping do bot e da API',
    
    /**
     * @param {import('discord.js').Message} message
     * @param {string[]} args
     */
    async execute(message) {
        try {
            const start = Date.now();
            const sent = await message.channel.send('🏓 Pinging...');
            
            const latency = Date.now() - start;
            const apiPing = Math.round(message.client.ws.ping);

            await sent.edit(
                `<:MahiroStare:1169227942262480907> Ahm… pong? Acho que é isso que eu devia dizer, né?\n\n` +
                `⏱️ **Latência:** \`${latency}ms\`\n` +
                `🌐 **API:** \`${apiPing}ms\``
            );
        } catch (err) {
            console.error(`[Ping] Erro ao medir ping:`, err);
            await message.channel.send('❌ Oops... algo deu errado ao medir o ping.');
        }
    },
};
