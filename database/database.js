const colors = require('colors');
const { cert, getApps, initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

function loadServiceAccount() {
    const rawCredentials = process.env.MAHIRON_SDK;

    if (!rawCredentials) {
        throw new Error('Variável MAHIRON_SDK ausente no ambiente');
    }

    try {
        return JSON.parse(rawCredentials);
    } catch (error) {
        throw new Error(`MAHIRON_SDK não contém um JSON válido: ${error.message}`);
    }
}

const app = getApps()[0] || initializeApp({
    credential: cert(loadServiceAccount())
});

const database = getFirestore(app);

console.log(colors.green('[Database] Cloud Firestore inicializado'));

module.exports = database;
