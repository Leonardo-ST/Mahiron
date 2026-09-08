const { MusicError } = require('./errors');

class MusicService {
    constructor(manager) {
        this.manager = manager;
        this.guildLocks = new Map();
    }

    getPlayer(guildId) {
        return this.manager.getPlayer(guildId);
    }

    hasConnectedNode() {
        try {
            return this.manager.nodeManager.leastUsedNodes().some((node) => node.connected);
        } catch {
            return false;
        }
    }

    async play({ guildId, voiceChannelId, textChannelId, query, requester }) {
        return this.withGuildLock(guildId, async () => {
            this.assertNodeAvailable();
            let player = this.getPlayer(guildId);
            const createdPlayer = !player;

            if (player && player.voiceChannelId && player.voiceChannelId !== voiceChannelId) {
                throw new MusicError('DIFFERENT_VOICE_CHANNEL', 'O player está sendo usado em outro canal de voz.');
            }

            if (!player) {
                player = this.manager.createPlayer({
                    guildId,
                    voiceChannelId,
                    textChannelId,
                    selfDeaf: true,
                    selfMute: false
                });
            }

            try {
                if (!player.connected) await player.connect();

                const result = await player.search(query, requester, false);
                if (result.exception) {
                    throw new MusicError('LOAD_FAILED', result.exception.message || 'O Lavalink não conseguiu carregar a faixa.');
                }

                const tracks = result.tracks || [];
                if (tracks.length === 0) throw new MusicError('NO_RESULTS', 'Nenhuma música foi encontrada.');

                const selectedTracks = result.loadType === 'playlist' ? tracks : [tracks[0]];
                const shouldStart = !player.queue.current && !player.playing;
                await player.queue.add(selectedTracks);
                if (shouldStart) await player.play();

                return { player, tracks: selectedTracks, playlist: result.playlist, started: shouldStart };
            } catch (error) {
                if (createdPlayer) await this.safeDestroy(player, 'Falha ao preparar a reprodução');
                if (error instanceof MusicError) throw error;
                throw this.normalizeLavalinkError(error);
            }
        });
    }

    async pause(guildId) {
        return this.withGuildLock(guildId, async () => {
            const player = this.requireCurrentPlayer(guildId);
            if (player.paused) throw new MusicError('ALREADY_PAUSED', 'A música já está pausada.');
            await player.pause();
            return player.queue.current;
        });
    }

    async resume(guildId) {
        return this.withGuildLock(guildId, async () => {
            const player = this.requireCurrentPlayer(guildId);
            if (!player.paused) throw new MusicError('NOT_PAUSED', 'A música não está pausada.');
            await player.resume();
            return player.queue.current;
        });
    }

    async skip(guildId) {
        return this.withGuildLock(guildId, async () => {
            const player = this.requireCurrentPlayer(guildId);
            const skipped = player.queue.current;
            await player.skip(0, false);
            return skipped;
        });
    }

    async stop(guildId) {
        return this.withGuildLock(guildId, async () => {
            const player = this.requireCurrentPlayer(guildId);
            await player.stopPlaying(true, false);
            await this.safeDestroy(player, 'Comando stop');
            return true;
        });
    }

    queue(guildId) {
        const player = this.getPlayer(guildId);
        if (!player || (!player.queue.current && player.queue.tracks.length === 0)) {
            throw new MusicError('EMPTY_QUEUE', 'A fila está vazia.');
        }
        return { current: player.queue.current, tracks: [...player.queue.tracks] };
    }

    nowPlaying(guildId) {
        return this.requireCurrentPlayer(guildId).queue.current;
    }

    assertSameVoiceChannel(guildId, voiceChannelId) {
        const player = this.getPlayer(guildId);
        if (player?.voiceChannelId && player.voiceChannelId !== voiceChannelId) {
            throw new MusicError('DIFFERENT_VOICE_CHANNEL', 'Você precisa estar no mesmo canal de voz que o bot.');
        }
    }

    async cleanup(guildId, reason = 'Fila encerrada') {
        const player = this.getPlayer(guildId);
        if (player) await this.safeDestroy(player, reason);
    }

    requireCurrentPlayer(guildId) {
        const player = this.getPlayer(guildId);
        if (!player?.queue.current) throw new MusicError('NOTHING_PLAYING', 'Não há música tocando agora.');
        return player;
    }

    assertNodeAvailable() {
        if (!this.hasConnectedNode()) {
            throw new MusicError('NODE_OFFLINE', 'O Lavalink está offline. Inicie o processo Java local e tente novamente.');
        }
    }

    normalizeLavalinkError(error) {
        const message = String(error?.message || error);
        if (/ECONNREFUSED|fetch failed|socket|not connected|no.*node/i.test(message)) {
            return new MusicError('NODE_OFFLINE', 'Não foi possível conectar ao Lavalink local.', error);
        }
        return new MusicError('LOAD_FAILED', 'Ocorreu um erro ao carregar a música.', error);
    }

    async safeDestroy(player, reason) {
        try {
            await player.destroy(reason);
        } catch (error) {
            console.error('[Música] Erro ao limpar player:', error);
        }
    }

    async withGuildLock(guildId, operation) {
        const previous = this.guildLocks.get(guildId) || Promise.resolve();
        const current = previous.catch(() => {}).then(operation);
        this.guildLocks.set(guildId, current);
        try {
            return await current;
        } catch (error) {
            if (error instanceof MusicError) throw error;
            throw this.normalizeLavalinkError(error);
        } finally {
            if (this.guildLocks.get(guildId) === current) this.guildLocks.delete(guildId);
        }
    }
}

module.exports = MusicService;
