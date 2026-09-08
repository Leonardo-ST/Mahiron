module.exports = {
    name: 'messageCreate',
    async execute(message, client) {
        const PREFIX = 'm.'; //coloque o prefixo desejado aqui
        
        if (message.author.bot) return;
        if (!message.content.startsWith(PREFIX)) return;

        const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
        const commandName = args.shift().toLowerCase();
        if (!commandName) return;

        const command = client.commands.get(commandName);
        if (!command) return;

        try {
            await command.execute(message, args, client);
        } catch (err) {
            console.error('Erro ao executar comando:', err);
            await message.reply(`Ocorreu um erro ao executar o comando.\n\nErro: ${err}`).catch((replyError) => {
                console.error('Erro ao responder sobre falha do comando:', replyError);
            });
        }
    }
};
