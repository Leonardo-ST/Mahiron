/**
 * Retorna uma referência para o VIP sem precisar consultar uma collection.
 * @param {import('firebase-admin/firestore').Firestore} database
 * @param {string} guildId
 * @param {string} userId
 */
function timedRoleDocument(database, guildId, userId) {
    return database.collection('timedRoles').doc(`${guildId}_${userId}`);
}

/**
 * Mantém nomes comuns intactos e escapa os dois caracteres que poderiam causar
 * colisão ou criar segmentos extras em um caminho do Firestore.
 */
function encodeDocumentId(value) {
    return String(value).replace(/%/g, '%25').replace(/\//g, '%2F');
}

function webhookDocument(database, name) {
    return database.collection('webhooks').doc(encodeDocumentId(name));
}

module.exports = {
    encodeDocumentId,
    timedRoleDocument,
    webhookDocument
};
