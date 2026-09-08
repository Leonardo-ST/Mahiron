module.exports = {
    name: 'raw',
    execute(packet, _shardId, client) {
        if (!client?.music?.handleRaw) return;
        return client.music.handleRaw(packet);
    }
};
