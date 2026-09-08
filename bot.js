const colors = require('colors');
const dotenvResult = require('dotenv').config();
const { Client, GatewayIntentBits, Collection, Partials } = require('discord.js');
const database = require('./database/database');
const { createMusicSystem } = require('./services/music');

// Configuração inicial
if (dotenvResult.error) {
    console.log(colors.red('Erro ao carregar o arquivo .env'));
} else {
    const count = Object.keys(dotenvResult.parsed).length;
    console.log(colors.yellow(`[Dotenv] ${count} variáveis de ambiente carregadas do .env`));
}

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildVoiceStates
    ],
    partials: [Partials.Channel]
});

client.commands = new Collection();
client.music = createMusicSystem(client);

// Carrega os handlers
const commandHandler = require('./handlers/commands');
const eventHandler = require('./handlers/events');

// Inicializa os handlers
commandHandler(client);
eventHandler(client);

// Tratamento de erros
process.on('unhandledRejection', (err) => {
    console.error(colors.red('[Erro não tratado]'), err);
});


// Verifica se o token do bot está presente
if (!process.env.DISCORD_TOKEN) {
    console.log(colors.red('Variável DISCORD_TOKEN ausente no .env'));
    process.exit(1);
}

// Login do bot
client.login(process.env.DISCORD_TOKEN).catch((error) => {
    console.error(colors.red('[Client] Falha ao conectar ao Discord:'), error);
});
