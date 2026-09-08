const { LavalinkManager } = require('lavalink-client');
const MusicService = require('./MusicService');

function envBoolean(value, fallback = false) {
    if (value === undefined) return fallback;
    return String(value).toLowerCase() === 'true';
}

function createMusicSystem(client) {
    let initialized = false;
    const manager = new LavalinkManager({
        nodes: [{
            id: 'local',
            host: process.env.LAVALINK_HOST || '127.0.0.1',
            port: Number(process.env.LAVALINK_PORT || 2333),
            authorization: process.env.LAVALINK_PASSWORD || 'change-me',
            secure: envBoolean(process.env.LAVALINK_SECURE),
            retryAmount: 20,
            retryDelay: 5_000
        }],
        sendToShard: (guildId, payload) => {
            const guild = client.guilds.cache.get(guildId);
            if (guild) guild.shard.send(payload);
        },
        autoSkip: true,
        autoSkipOnResolveError: true,
        autoMove: false,
        playerOptions: {
            defaultSearchPlatform: 'ytmsearch',
            onDisconnect: { autoReconnect: true, destroyPlayer: false },
            maxErrorsPerTime: { threshold: 35_000, maxAmount: 5 },
            onEmptyQueue: { destroyAfterMs: 30_000 }
        }
    });

    const service = new MusicService(manager);
    const notify = (player, content) => {
        const channel = player?.textChannelId && client.channels.cache.get(player.textChannelId);
        if (channel?.isTextBased()) {
            void channel.send(content).catch((error) => console.error('[Música] Falha ao enviar aviso:', error));
        }
    };

    manager.on('trackStart', (player, track) => {
        if (track) notify(player, `▶️ Tocando agora: **${track.info.title}** — ${track.info.author}`);
    });
    manager.on('trackStuck', (player, track, payload) => {
        console.error(`[Lavalink] Faixa travada (${payload.thresholdMs}ms):`, track?.info?.title);
        notify(player, '⚠️ A faixa travou. Tentando avançar para a próxima...');
    });
    manager.on('trackError', (player, track, payload) => {
        console.error('[Lavalink] Exceção na faixa:', track?.info?.title, payload.exception);
        notify(player, '⚠️ Não foi possível reproduzir esta faixa. Tentando a próxima...');
    });
    manager.on('queueEnd', (player) => {
        notify(player, '✅ A fila terminou. Saindo do canal de voz.');
        void service.cleanup(player.guildId).catch((error) => console.error('[Música] Falha no cleanup:', error));
    });
    manager.on('playerDisconnect', (player) => {
        notify(player, '⚠️ A conexão de voz caiu. Tentando reconectar...');
    });

    manager.nodeManager.on('connect', (node) => console.log(`[Lavalink] Node "${node.id}" conectado.`));
    manager.nodeManager.on('reconnecting', (node) => console.warn(`[Lavalink] Reconectando ao node "${node.id}"...`));
    manager.nodeManager.on('disconnect', (node, reason) => {
        console.warn(`[Lavalink] Node "${node.id}" desconectado: ${reason?.reason || reason?.code || 'sem detalhe'}`);
        for (const player of manager.players.values()) {
            if (player.node?.id === node.id) notify(player, '⚠️ O Lavalink desconectou. A reconexão automática foi iniciada.');
        }
    });
    manager.nodeManager.on('error', (node, error) => {
        console.error(`[Lavalink] Erro no node "${node.id}":`, error.message);
    });

    return {
        manager,
        service,
        async init(user) {
            const result = await manager.init({ id: user.id, username: user.username });
            initialized = true;
            return result;
        },
        handleRaw(packet) {
            if (!initialized) return Promise.resolve();
            return manager.sendRawData(packet);
        }
    };
}

module.exports = { createMusicSystem };
