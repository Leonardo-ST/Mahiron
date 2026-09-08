const { PermissionFlagsBits } = require('discord.js');
const { MusicError } = require('./errors');

function formatDuration(milliseconds, stream = false) {
    if (stream) return 'ao vivo';
    const totalSeconds = Math.floor((milliseconds || 0) / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return hours > 0
        ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
        : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function trackLabel(track) {
    if (!track) return 'desconhecida';
    return `**${track.info.title}** — ${track.info.author} \`${formatDuration(track.info.duration, track.info.isStream)}\``;
}

function errorMessage(error) {
    if (error instanceof MusicError) return `❌ ${error.message}`;
    console.error('[Música] Erro inesperado no comando:', error);
    return '❌ Ocorreu um erro inesperado no sistema de música.';
}

function requireVoice(message, checkPermissions) {
    const channel = message.member?.voice?.channel;
    if (!channel) throw new MusicError('USER_NOT_IN_VOICE', 'Entre em um canal de voz primeiro.');

    if (checkPermissions) {
        const permissions = channel.permissionsFor(message.guild.members.me);
        if (!permissions?.has(PermissionFlagsBits.Connect)) {
            throw new MusicError('MISSING_CONNECT', 'Não tenho a permissão **Connect** nesse canal.');
        }
        if (!permissions.has(PermissionFlagsBits.Speak)) {
            throw new MusicError('MISSING_SPEAK', 'Não tenho a permissão **Speak** nesse canal.');
        }
    }
    return channel;
}

async function executeMusicCommand(action, message, args, client) {
    try {
        if (!message.guild || !message.member) throw new MusicError('GUILD_ONLY', 'Este comando só funciona em um servidor.');

        const voiceChannel = requireVoice(message, action === 'play');
        const music = client.music.service;
        music.assertSameVoiceChannel(message.guild.id, voiceChannel.id);

        if (action === 'play') {
            const query = args.join(' ').trim();
            if (!query) return message.reply('Use: `m.play <nome ou URL>`');
            const result = await music.play({
                guildId: message.guild.id,
                voiceChannelId: voiceChannel.id,
                textChannelId: message.channel.id,
                query,
                requester: message.author
            });
            if (result.tracks.length > 1) {
                return message.reply(`✅ **${result.tracks.length} faixas** adicionadas da playlist/álbum.`);
            }
            return message.reply(`${result.started ? '▶️ Reprodução iniciada' : '✅ Adicionada à fila'}: ${trackLabel(result.tracks[0])}`);
        }
        if (action === 'pause') {
            await music.pause(message.guild.id);
            return message.reply('⏸️ Música pausada.');
        }
        if (action === 'resume') {
            await music.resume(message.guild.id);
            return message.reply('▶️ Reprodução retomada.');
        }
        if (action === 'skip') {
            const track = await music.skip(message.guild.id);
            return message.reply(`⏭️ Pulada: ${trackLabel(track)}`);
        }
        if (action === 'stop') {
            await music.stop(message.guild.id);
            return message.reply('⏹️ Reprodução encerrada, fila limpa e canal desconectado.');
        }
        if (action === 'nowplaying') {
            const player = music.getPlayer(message.guild.id);
            const track = music.nowPlaying(message.guild.id);
            return message.reply(`🎵 Tocando agora: ${trackLabel(track)}\nPosição: \`${formatDuration(player.position)}\``);
        }
        if (action === 'queue') {
            const queue = music.queue(message.guild.id);
            const upcoming = queue.tracks.slice(0, 10)
                .map((track, index) => `${index + 1}. ${trackLabel(track)}`)
                .join('\n');
            const remainder = queue.tracks.length > 10 ? `\n… e mais ${queue.tracks.length - 10} faixa(s).` : '';
            return message.reply(`🎶 **Tocando:** ${trackLabel(queue.current)}\n\n**Próximas:**\n${upcoming || 'Nenhuma.'}${remainder}`);
        }
    } catch (error) {
        return message.reply(errorMessage(error)).catch((replyError) => {
            console.error('[Música] Também não foi possível responder ao comando:', replyError);
        });
    }
}

function createMusicCommand(name, aliases = []) {
    return {
        name,
        aliases,
        description: `Comando de música: ${name}`,
        execute(message, args, client) {
            return executeMusicCommand(name, message, args, client);
        }
    };
}

module.exports = { createMusicCommand, formatDuration, trackLabel };
