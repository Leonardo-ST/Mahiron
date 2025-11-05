const fs = require('fs');
const path = require('path');
const colors = require('colors');

module.exports = (client) => {
    const commandsPath = path.join(__dirname, '..', 'commands');

    if (!fs.existsSync(commandsPath)) {
        console.log(colors.red('[Handler] ❌ Crie uma pasta "commands" para adicionar comandos!'));
        return;
    }

    const commandFiles = fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'));

    for (const file of commandFiles) {
        const command = require(path.join(commandsPath, file));

        if (!command?.name || typeof command.execute !== 'function') {
            console.log(colors.red(`[Comandos] ⚠️ Comando ${file} inválido!`));
            continue;
        }

        client.commands.set(command.name, command);

        if (Array.isArray(command.aliases)) {
            for (const alias of command.aliases) {
                client.commands.set(alias, command);
            }
        }

        console.log(colors.blue(`[Comandos] ✅ ${command.name} carregado!`));
    }

    console.log(colors.green(`[Handler] ${client.commands.size} comandos prontos.`));
};
