const fs = require('fs');
const path = require('path');
const colors = require('colors');

module.exports = (client) => {
    const eventsPath = path.join(__dirname, '..', 'events');

    if (!fs.existsSync(eventsPath)) {
        console.log(colors.red('[Handler] Crie uma pasta "events" para adicionar eventos!'));
        return;
    }

    const eventFiles = fs.readdirSync(eventsPath).filter(f => f.endsWith('.js'));

    for (const file of eventFiles) {
        const event = require(path.join(eventsPath, file));

        if (!event?.name || typeof event.execute !== 'function') {
            console.log(colors.red(`[Eventos] Evento ${file} inválido!`));
            continue;
        }

        // Atualização para evitar o DeprecationWarning
        const eventName = event.name === 'ready' ? 'clientReady' : event.name;

        const runEvent = (...args) => {
            Promise.resolve(event.execute(...args, client)).catch((error) => {
                console.error(`[Eventos] Erro não tratado em ${eventName}:`, error);
            });
        };

        if (event.once) {
            client.once(eventName, runEvent);
        } else {
            client.on(eventName, runEvent);
        }

        console.log(colors.yellow(`[Eventos] ${eventName} carregado!`));
    }

    console.log(colors.green(`[Handler] ${eventFiles.length} eventos prontos.`));
};
