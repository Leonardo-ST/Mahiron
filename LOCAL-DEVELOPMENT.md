# Stack local da Mahiron (Windows)

Na raiz do projeto:

```powershell
npm run local:start
npm run local:stop
```

Alternativamente, de qualquer pasta, execute os arquivos `start-local.ps1` e
`stop-local.ps1` pelo caminho correspondente. A raiz e os caminhos dos processos
sao calculados com `$PSScriptRoot`, sem depender do diretorio atual.

O launcher exige Deno e Node no PATH, dependencias npm ja instaladas, Java em
`tools/jdk-21.0.12.1+1/bin/java.exe`, `lavalink/Lavalink.jar` e o yt-cipher ja
preparado em `lavalink/yt-cipher/` (incluindo ejs). Nada e instalado pelo launcher.
Veja `lavalink/REMOTE-CIPHER.md` para preparar o cipher manualmente.

Variaveis do processo atual prevalecem sobre `.env`. O arquivo e apenas lido,
usando o parser dotenv instalado. Defaults locais: host 127.0.0.1, porta 2333,
TLS false, password Lavalink `change-me`, `YT_CIPHER_PASSWORD=change-me-cipher`.
O cipher recebe essa ultima senha como `API_TOKEN`, bind 127.0.0.1:8001,
`OVERRIDE_PLAYER_VARIANT=IAS` e `MAX_THREADS=2`.

O token YouTube vem de `YOUTUBE_REFRESH_TOKEN` ou do arquivo existente
`lavalink/secrets/youtube-refresh-token.dpapi`, decifrado pelo mesmo usuario
Windows que o criou. Sem token, o launcher falha: conclua antes o OAuth manual
descrito em `lavalink/README.md`. Nenhum segredo entra nos registros de PIDs ou
nos argumentos da linha de comando. O ambiente do launcher e restaurado ao sair;
os filhos herdam as variaveis necessarias.

Ordem: yt-cipher, conexao TCP em 127.0.0.1:8001, Lavalink, conexao TCP em
127.0.0.1:2333, bot. O timeout padrao e 120 segundos por servico; para aumentar:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ./start-local.ps1 -TimeoutSeconds 300
```

Porta aberta confirma que o servidor aceita TCP, nao autentica a API nem comprova
OAuth, conexao Discord ou playback. Se uma porta ja estiver ocupada, o launcher
recusa iniciar: nao reutiliza nem mata o processo desconhecido. Um lock impede
start/stop simultaneos deste launcher. Falha parcial encerra os processos criados
pela tentativa atual.

Os processos rodam em segundo plano, sem janelas. Sua saida bruta e descartada,
pois o plugin pode imprimir tokens OAuth. O launcher mostra apenas status e erros
controlados. Logs que o proprio Lavalink grava em `lavalink/logs/` continuam sob a
configuracao existente e podem conter secrets: nao os compartilhe. Para investigar
uma falha detalhada, pare o stack e use o procedimento manual em terminal privado.

`stop-local.ps1` usa somente os registros em `.local-pids/`, verificando PID,
instante de criacao e caminho do executavel. Cada PID identifica um PowerShell
supervisor exclusivo que aguarda seu servico; o encerramento inclui a arvore
desse supervisor, na ordem bot, Lavalink, cipher. Nao usa busca por nome generico
de Java, Node ou Deno. Registros antigos com PID reutilizado nao autorizam matar
o novo processo. Nao apague os registros enquanto o stack estiver ativo.

O encerramento e forcado (taskkill /T /F), nao um shutdown gracioso. As filas sao
transitorias. Nao ha reinicio automatico ou monitoramento depois que o launcher
termina; execute stop antes de uma nova tentativa de start.
