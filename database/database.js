const colors = require('colors');
//cria uma conecção com a firebase
const { initializeApp } = require('firebase/app');
const { getDatabase } = require('firebase/database');

// Sua configuração do Firebase aqui
const firebaseConfig = {
    apiKey: process.env.API_KEY,
    authDomain: process.env.AUTH_DOMAIN,
    databaseURL: process.env.DATABASE_URL,
    projectId: process.env.PROJECT_ID,
    storageBucket: process.env.STORAGE_BUCKET,
    messagingSenderId: process.env.MESSAGING_SENDER_ID,
    appId: process.env.APP_ID,
    measurementId: process.env.MEASUREMENT_ID
};

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);

// Exporta o database para uso em outros arquivos
const {set, ref, onValue } = require('firebase/database');

// Teste de conexão
const connectedRef = ref(database, '.info/connected');
onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
        console.log(colors.green('[Database] Conectado ao Firebase Database'));
    } else {
        console.log(colors.red('[Database] Desconectado do Firebase Database'));
    }
});

module.exports = database;