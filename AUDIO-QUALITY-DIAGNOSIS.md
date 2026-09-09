# Diagnóstico de fidelidade — Mahiron

Data: 08/09/2026. **Nota: o texto inicial é o histórico da primeira rodada; veja a continuação A/B ao final para os novos testes e a conclusão atual.** Nenhuma configuração, dependência ou código de reprodução foi alterado. Não houve instalação de FFmpeg, troca de clients, remoção de OAuth/yt-cipher, reinício ou comando de playback.

## Resultado principal

A nova resolução da faixa que estava no player retornou **itag 18, MP4 com vídeo e áudio HE-AAC/SBR estéreo de aproximadamente 48 kb/s**. Esse é um candidato concreto para a perda de presença percebida. Não é uma comprovação subjetiva da causa, nem uma captura da conexão de mídia que o player já tinha aberto.

O estado real do player, consultado por GET na API local, mostrou **volume 100 e filters: {}**. Não há evidência de equalização, karaoke, low-pass ou mistura de canais aplicada pela Mahiron.

## Evidências e limites

- `/v4/info`: Lavalink 4.2.2; Lavaplayer 2.2.6; youtube-plugin b33460b38ad13b5cd07da75e46444397cf0ea2df; lavasrc-plugin 4.8.1.
- Dependência local efetivamente instalada: lavalink-client 2.10.0.
- Log de inicialização: clients TVHTML5, WEB, WEB_REMIX.
- GET do player: conectado, não pausado, volume 100, filtros vazios, fonte youtube.
- Faixa observada: `ViOzYSYWCMM`, “新時代 (ウタ from ONE PIECE FILM RED) - New Genesis (UTA from ONE PIECE FILM RED)”.
- Consulta de mídia: `GET /youtube/stream/ViOzYSYWCMM?withClient=TVHTML5`, sem especificar itag. Essa rota oficial usa `getBestFormat()`, o OAuth existente e o cipher existente. Ela abre uma consulta independente e não altera o player.
- Resposta: HTTP 200, `video/mp4`, comprimento total anunciado de 2.406.837 bytes.
- Consulta explícita de itag 18: mesmo comprimento; os primeiros 2.113.520 bytes coincidiram integralmente com a seleção automática. SHA-256 do prefixo: `949b8b78bf7a757e0256714854884d8ceda344ec63df074addddc7bc655c15fb`.
- Cabeçalhos e tabelas MP4 foram lidos diretamente com Node.js. Um probe temporário isolado utilizou o decoder e as bibliotecas já incluídos no Lavalink.jar, sem conectar ao Discord.

**Limite temporal:** o formato da sessão de mídia já aberta não é exposto pelo GET do player. A conclusão sobre itag/codec é comprovada para a nova resolução da mesma faixa, no mesmo servidor/client, durante a investigação. Confirmar o mesmo dado dentro do playback exige logging no início da próxima faixa.

## 1–6. Client, formatos, seleção, codec, bitrate e canais

`TV` é o nome de configuração da classe `Tv`, cujo identificador InnerTube é `TVHTML5`. Nesse snapshot usa clientVersion `7.20250319.10.00` e User-Agent de PlayStation 4. O client não fixa um itag: obtém formatos e deixa a seleção para `TrackFormats`.

Fonte: [Tv.java no commit instalado](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/common/src/main/java/dev/lavalink/youtube/clients/Tv.java).

Resultado das consultas explícitas pela rota oficial, sempre com TVHTML5:

| itag solicitado | HTTP | Resultado |
|---|---:|---|
| automático | 200 | Mesmo conteúdo que itag 18 no prefixo comparado |
| 18 | 200 | MP4 com vídeo e áudio |
| 139 | 400 | Não disponibilizado nessa consulta |
| 140 | 400 | Não disponibilizado nessa consulta |
| 141 | 400 | Não disponibilizado nessa consulta |
| 249 | 400 | Não disponibilizado nessa consulta |
| 250 | 400 | Não disponibilizado nessa consulta |
| 251 | 400 | Mensagem confirmada: `No formats found with the requested itag.` |

Isso **não é a lista bruta completa de formatos oferecidos pelo YouTube**. A rota trabalha com os formatos que o plugin conseguiu extrair. O parser descarta entradas sem URL/signatureCipher utilizável e, em mídia não live, sem contentLength, com exceção de itag 18. Portanto, não distingue “YouTube não ofereceu” de “YouTube ofereceu metadados, mas o parser descartou”. Não foram enumerados todos os itags possíveis nem feitas consultas com outros clients.

Fontes: [StreamingNonMusicClient.java](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/common/src/main/java/dev/lavalink/youtube/clients/skeleton/StreamingNonMusicClient.java), [YoutubeRestHandler.java](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/plugin/src/main/java/dev/lavalink/youtube/plugin/YoutubeRestHandler.java).

O algoritmo considera a faixa de áudio padrão e formatos reconhecidos. Prioridade por categoria: WebM/Opus, WebM/Vorbis, MP4/AAC-LC, WebM com vídeo/Vorbis, MP4 com vídeo/AAC-LC. Na mesma categoria compara bitrate, com uma regra contra substituir uma opção sem DRC por outra com DRC. Logo, “best” não significa o maior bitrate de todas as categorias. A regra DRC não constitui uma ordenação simétrica perfeita; sua presença não prova que DRC estava ativo nesta stream. Há ainda uma tentativa de excluir WebM multicanal, com a particularidade de que o primeiro candidato aceito passa antes desse teste.

Fontes: [TrackFormats.java](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/common/src/main/java/dev/lavalink/youtube/track/format/TrackFormats.java), [FormatInfo.java](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/common/src/main/java/dev/lavalink/youtube/track/format/FormatInfo.java).

Dados da mídia retornada:

| Campo | Medição |
|---|---|
| Container | MP4 com vídeo e áudio (`video/mp4`) |
| Sample entry de áudio | `mp4a` |
| Codec real indicado pelo AudioSpecificConfig | HE-AAC/SBR: object type 5, núcleo AAC-LC |
| Início do AudioSpecificConfig | `2b9208` |
| Frequência no sample entry / núcleo | 22.050 Hz |
| Frequência estendida SBR | 44.100 Hz |
| Saída efetiva do decoder, no probe | **44.100 Hz, 2 canais, 2.048 amostras/frame** |
| Bytes dos samples de áudio, tabela stsz | 1.370.539 |
| Duração da trilha de áudio | 5.035.008 / 22.050 = aproximadamente 228,345 s |
| Bitrate médio calculado, apenas áudio | **48.016,42 bit/s** |

O bitrate foi calculado por `8 × bytes dos samples de áudio / duração da trilha`; não inclui vídeo ou overhead do container. O campo `bitrate` original do JSON do YouTube não foi capturado; em formato multiplexado ele não deve ser confundido com o bitrate isolado do áudio.

A frequência de 22,05 kHz no cabeçalho **não significa que o PCM entregue ao pipeline esteja limitado a essa frequência**: o decoder confirmou a saída SBR em 44,1 kHz. A classificação MIME usada pelo seletor também não substitui a leitura do codec real no container.

## 7–8. Transcodificação e transformação de canais

Caminho estabelecido para a mídia inspecionada, combinando medição e código da versão:

```text
YouTube / TVHTML5 + OAuth
  → seleção automática equivalente ao itag 18
  → MP4 multiplexado: HE-AAC/SBR, ~48 kb/s, 2 canais
  → yt-cipher resolve a URL; não processa samples de áudio
  → Lavaplayer extrai a trilha AAC do MP4
  → decoder nativo: PCM 44.100 Hz / 2 canais
  → resampling para 48.000 Hz
  → encoder Opus, configuração de qualidade 10
  → frames Opus estéreo / 48 kHz / 20 ms
  → provider do Lavalink / transporte de voz
  → Discord
```

O percurso AAC passa necessariamente por decode e encode para Opus. Não há passthrough AAC para Discord. A configuração padrão de saída do Lavaplayer é `DISCORD_OPUS = new OpusAudioDataFormat(2, 48000, 960)`. O provider do Lavalink entrega os frames ao transporte; Discord.js e lavalink-client controlam o player e a conexão, sem transcodificar a música em Node.js.

O código cria conversão de canais somente se entrada e saída tiverem contagens diferentes. Aqui são 2 → 2: **não há downmix estéreo → mono nesse percurso**. Para fontes mono o conversor pode duplicar o canal; para outras contagens há adaptação, mas isso não foi acionado pela amostra. Dois canais não provam, por si só, separação estéreo no conteúdo original.

Se uma fonte já for Opus compatível com o formato de saída, volume 100 e nenhuma filterFactory, `OpusPacketRouter` pode encaminhar os pacotes sem recodificar. Codec Opus sozinho não garante passthrough: frequência, canais e tamanho do frame também precisam coincidir.

Fontes oficiais inspecionadas: [sources.jar publicado de Lavaplayer 2.2.6](https://maven.lavalink.dev/releases/dev/arbjerg/lavaplayer/2.2.6/lavaplayer-2.2.6-sources.jar), classes `AudioPipelineFactory`, `OpusPacketRouter`, `AacPacketRouter`, `MpegAacTrackConsumer`, `ChannelCountPcmAudioFilter`, `StandardAudioDataFormats`; [LavalinkPlayer.kt 4.2.2](https://github.com/lavalink-devs/Lavalink/blob/4.2.2/LavalinkServer/src/main/java/lavalink/server/player/LavalinkPlayer.kt).

Detalhe verificado: esse MP4 tem decoderConfig de 25 bytes; `MpegFileLoader` 2.2.6 descarta configurações maiores que 8 bytes, fazendo o consumer usar a configuração AAC-LC com frequência do container. Reproduzi esse caminho no probe e também testei configuração explícita SBR: **ambos resolveram 44.100 Hz e 2 canais**. Portanto, esse detalhe não comprovou uma falha de reconhecimento de SBR neste caso.

O bitrate efetivo dos pacotes Opus enviados não foi medido. `opusEncodingQuality` não informa esse bitrate. Também não foi capturado ou auditado o processamento posterior no cliente Discord.

## 9–11. Filtros, volume e qualidade configurada

| Item | Resultado |
|---|---|
| Filtros do player em execução | `{}` pela API |
| Volume do player em execução | `100` pela API |
| opusEncodingQuality no YAML | `10` |
| Valor decorrente do YAML e código oficial | `10`, máximo; o default também é 10 |
| Leitura direta do campo Java em memória | Não realizada; a API pública não o expõe |
| resamplingQuality no YAML | `HIGH` |

Não encontrei override de áudio no launcher examinado. `AudioPlayerConfiguration` aplica a opção 0–10 ao Lavaplayer. Não existe ganho adicional aumentando esse valor acima de 10. Uma recodificação melhor não recupera informação já perdida numa fonte comprimida a ~48 kb/s.

Fonte: [AudioPlayerConfiguration.kt 4.2.2](https://github.com/lavalink-devs/Lavalink/blob/4.2.2/LavalinkServer/src/main/java/lavalink/server/config/AudioPlayerConfiguration.kt).

Revisão de `bot.js`, `services`, `commands`, `events` e `handlers`: não foram encontradas aplicações de equalizer, filters, karaoke, lowPass, channelMix, rotation, distortion, timescale, tremolo, vibrato, `player.filterManager` ou ajuste de volume. `MusicService.js` cria o player sem volume explícito; lavalink-client 2.10.0 inicia em 100. `commands/eval.js` admite código dinâmico autorizado, de modo que a revisão estática não prova o histórico de tudo que já foi executado; o GET atual confirma os filtros vazios.

Em `application.yml`, `lavalink.server.filters.*: true` habilita a disponibilidade desses recursos, não a aplicação automática. `selfDeaf`/`selfMute` controlam o estado de voz; não são efeitos. Buffers, trackStuckThreshold e useSeekGhosting não configuram equalização. Os providers Lavasrc e a busca `ytmsearch` podem resolver uma gravação diferente; isso afeta a escolha do conteúdo, sem equivaler a um filtro PCM.

## 12. TV versus WEB/MUSIC

O client e seu perfil de requisição podem produzir respostas de streaming diferentes. Não há regra no seletor que obrigue TV a usar AAC ou baixa qualidade. O TV instalado utiliza User-Agent de PlayStation; WEB utiliza outro perfil; MUSIC/WEB_REMIX não suporta carregamento de formatos nessa implementação. Buscar com MUSIC não implica reproduzir uma stream de YouTube Music.

Com WEB playback false e MUSIC sem format loading, TV é o caminho elegível de playback na configuração examinada. O processamento não compara a qualidade de todos os clients: percorre os elegíveis e utiliza o primeiro que consegue reproduzir.

Não troquei clients nem habilitei WEB para comparação. Assim, **não há medição A/B que prove que WEB entregaria algo melhor para essa faixa e conta**. Há evidência concreta de áudio de baixo bitrate na resposta utilizável de TV. Ainda falta distinguir limitação da resposta do YouTube, efeito do perfil de TV e descarte pelo parser.

Fontes: [MusicClient.java](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/common/src/main/java/dev/lavalink/youtube/clients/skeleton/MusicClient.java), [YoutubeAudioTrack.java](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/common/src/main/java/dev/lavalink/youtube/track/YoutubeAudioTrack.java).

## 13. Logging oficial e diagnóstico seguro

Há logs DEBUG oficiais, mas não um único switch que registre com segurança todos os campos pedidos:

- `dev.lavalink.youtube.track.YoutubeAudioTrack`: registra client e URL assinada ao começar. A URL pode identificar o itag, mas contém dados de acesso; não habilitei esse logger.
- `dev.lavalink.youtube.plugin.YoutubeRestHandler`: registra o itag selecionado na rota de inspeção REST. Não registra a seleção do player Discord.
- `dev.lavalink.youtube.clients.skeleton.StreamingNonMusicClient`: explica alguns descartes, mas certos caminhos imprimem o JSON do formato, incluindo URLs/cipher. Não habilitar globalmente sem sanitização.
- `com.sedmelluq.discord.lavaplayer.container.mpeg.MpegAacTrackConsumer`: registra frequência e canais esperados do container. Neste exemplo registraria 22.050 Hz, que não é o PCM final após SBR.
- `com.sedmelluq.discord.lavaplayer.container.common.OpusPacketRouter`: registra ativação de reencode e mudança para passthrough; a ausência de mensagem não comprova o modo inicial.
- `lavalink.server.config.AudioPlayerConfiguration`: registra os valores aplicados de qualidade durante a inicialização.

O logger pode ser configurado por classe em `logging.level`, mas isso não foi aplicado nem houve reinício. `trace=true` nas requisições REST não é uma medição de codec. Track.info não contém bitrate/sample rate da stream; logging apenas em trackStart do bot não resolve essa lacuna.

Instrumentação mínima proposta para completar a prova, ainda não aplicada:

1. No `StreamingNonMusicClient`, registrar por allowlist os campos primitivos de cada formato de `formats` e `adaptiveFormats`: itag, mimeType, bitrate, averageBitrate, audioSampleRate, audioChannels, isDrc, audioIsDefault; incluir somente booleanos para presença de URL/cipher/contentLength e um motivo de descarte.
2. No `YoutubeAudioTrack`, imediatamente após `getBestFormat()`, registrar client, videoId e os campos seguros do formato selecionado. Nunca utilizar `StreamFormat.toString()`: ele inclui assinatura e parâmetros de cipher. O objeto nem armazena audioSampleRate neste snapshot; esse dado precisa vir do passo 1 ou do decoder.
3. No `AacPacketRouter`, quando `resolveStreamInfo()` retornar, registrar sampleRate, canais e frameSize efetivos. Registrar também outputFormat e qualidade do contexto, sem objetos de sessão.

Isso seria logging Java no ponto correto, sem mudar o algoritmo. Exige uma build instrumentada ou infraestrutura equivalente; não substituí o plugin em execução. O probe isolado e a API oficial já permitiram obter o principal diagnóstico sem essa intervenção.

## Menor mudança recomendada, sem aplicar

**Não há ajuste de volume, equalizer, resampling ou opusEncodingQuality sustentado por essas evidências.** A configuração de qualidade já está no máximo disponível; aplicar efeitos pode mascarar o problema e não recuperar fidelidade.

A menor tentativa operacional é usar uma URL direta de outra publicação oficial da mesma gravação, mantendo toda a stack, e verificar primeiro se TV retorna áudio de maior qualidade. Isso evita um possível resultado de busca/master inferior, mas só ajuda se a outra publicação realmente oferecer uma stream melhor ao TV.

Se o comportamento de ~48 kb/s/itag 18 se repetir, a menor correção técnica a perseguir é **restaurar acesso a um formato de áudio melhor no próprio caminho TV**, após o logging distinguir “formato ausente” de “descartado”. Se os formatos bons forem descartados, corrigir especificamente a extração/acesso correspondente. Se nem forem oferecidos, investigar a requisição/perfil TV e uma correção oficial compatível. Não há base ainda para prescrever uma linha exata no YAML ou prometer que mudar User-Agent resolveria sem regredir o playback.

Critério de sucesso: a mesma gravação resolver para uma stream de melhor fidelidade, idealmente Opus compatível com passthrough; confirmar itag, bitrate de áudio, canais e frequência, mantendo volume 100 e filtros vazios, e comparar a audição no mesmo canal. AAC de bitrate maior também pode melhorar a fonte, mesmo exigindo transcodificação. OAuth e yt-cipher não precisam ser removidos para esse diagnóstico.



---

## Continuação: A/B controlado de clients — 08/09/2026

**Conclusão nova: IOS fornece e reproduz AAC-LC audio-only itag 140 para o mesmo videoId `ViOzYSYWCMM`, com aproximadamente 128,0 kb/s de áudio medido. TVHTML5 continua selecionando itag 18. MWEB extrai Opus 251 de maior bitrate, mas sua mídia responde HTTP 403. Não houve passthrough Opus.**

Esta seção complementa e substitui as limitações/conclusões provisórias das seções 1–6, 12 e da recomendação anterior. O histórico anterior descreve somente a primeira rodada.

### Método e isolamento

- Mesmo videoId em todos os testes de formatos e playback: ViOzYSYWCMM. Mesmo computador/rede, youtube-plugin do mesmo snapshot e Lavaplayer 2.2.6 do Lavalink 4.2.2 instalado.
- Um processo Java isolado por client, sem fallback entre clients. As classes de playback são as dos JARs instalados; cópias temporárias de NonMusicClient e StreamingNonMusicClient apenas observam a resposta antes da validação e o resultado do parser original. AacPacketRouter e OpusPacketRouter receberam observação temporária do decoder/roteamento. Não houve mudança de seleção, requisição ou autenticação para fabricar um resultado.
- Logs das bibliotecas desativados no probe. Somente allowlist de campos e booleanos de presença foram emitidos. Não foram registrados corpos HTTP, URLs de mídia, signatures, cipher ou credenciais. As evidências sanitizadas estão em [AUDIO-QUALITY-AB-EVIDENCE.json](AUDIO-QUALITY-AB-EVIDENCE.json).
- OAuth configurado com a credencial efetiva da instância ativa, obtida pela API local e mantida em memória. A credencial do .env não correspondia à sessão ativa; a tentativa inicial com ela falhou HTTP 400 e foi excluída do A/B. Não houve edição ou remoção de OAuth.
- Mesmo yt-cipher local, configuração e autenticação existentes. Nenhuma instalação, FFmpeg, EQ, bass boost, mudança no application.yml, código de produção, restart ou alteração do player Discord.
- Playback significa execução real de YoutubeAudioTrack/Lavaplayer no probe, consumindo 500 frames (~10 s), volume 100, filterFactory nula e saída DISCORD_OPUS padrão. Não significa teste auditivo no canal Discord, reprodução integral ou garantia para outras faixas.

### Clients efetivamente disponíveis

O ClientProviderV4 registra ANDROID, ANDROID_MUSIC, ANDROID_VR, IOS, MUSIC, TV, WEB, WEBEMBEDDED, MWEB e TVHTML5_SIMPLY. Os nove restantes, excluindo MUSIC, suportam carregamento de formatos; MUSIC é WEB_REMIX e retorna supportsFormatLoading=false. TV é o nome no YAML e TVHTML5 o identificador, não dois clients distintos.

Somente TV declara supportsOAuth=true neste conjunto. Todos os outros declaram false. ANDROID_MUSIC não é a classe MUSIC: implementa playback, mas foi bloqueado nesta consulta. IOS e a família ANDROID declaram requirePlayerScript=false; WEB, MWEB, WEBEMBEDDED e os TV declaram true.

### Tabela final — utilizável significa mídia acessível, não apenas metadados

| Client | Melhor formato utilizável | Codec | Bitrate | Sample rate | Canais | Audio-only? | DRC? | Resultado |
|---|---|---|---|---|---:|---|---|---|
| TV / TVHTML5 | 18 | HE-AAC/SBR real | ~48,0 kb/s de áudio¹ | 44,1 kHz decodificados | 2 | Não | Ausente → false | Playback OK; formatos melhores descartados sem URL |
| WEB | Nenhum | — | — | — | — | — | — | 140/249/250/251 anunciados, todos descartados sem URL |
| MWEB | 18 acessível explicitamente; seleção automática falha | HE-AAC/SBR¹ | ~48,0 kb/s¹ | 22,05 kHz no JSON¹ | 2 | Não | Ausente → false | Escolhe 251, mas mídia retorna 403; 140/249/250/600 também 403 |
| ANDROID | 18 | HE-AAC/SBR¹ | ~48,0 kb/s¹ | 22,05 kHz no JSON¹ | 2 | Não | Ausente → false | Prefixo de mídia acessível; formatos superiores sem URL |
| ANDROID_MUSIC | Nenhum | — | — | — | — | — | — | LOGIN_REQUIRED, sem formatos retornados |
| ANDROID_VR | Nenhum | — | — | — | — | — | — | LOGIN_REQUIRED, sem formatos retornados |
| **IOS** | **140** | **AAC-LC** | **~128,0 kb/s medidos; 129,583 kb/s averageBitrate** | **44,1 kHz** | **2** | **Sim** | **Ausente → false** | **Mídia completa obtida e playback OK** |
| WEBEMBEDDED | Nenhum | — | — | — | — | — | — | ERROR, sem formatos retornados |
| TVHTML5_SIMPLY | Nenhum | — | — | — | — | — | — | UNPLAYABLE, sem formatos retornados |
| MUSIC / WEB_REMIX | Não suporta format loading | — | — | — | — | — | — | Somente busca/metadados; excluído do playback |

¹ A medição de ~48,0 kb/s e HE-AAC/SBR foi feita no itag 18 de TV no diagnóstico anterior; o decoder TV foi novamente confirmado em 44,1 kHz, 2 canais, 2048 amostras. Para MWEB/ANDROID foram verificados metadados equivalentes e leitura de 4096 bytes do itag 18, sem repetir a análise completa desses dois arquivos. Não confundir bitrate multiplexado de 84,376 kb/s com bitrate somente do áudio.

### Inventário completo dos formatos que continham áudio

Campos abaixo são os valores brutos do YouTube. isDrc ausente não é medição acústica de ausência de compressão; o parser assume false. Campos de URL/cipher foram examinados somente em memória. Todos os formatos listados tinham contentLength: nenhum descarte desta rodada foi por esse campo.

| Client | itag | mimeType | Codec MIME | bitrate / averageBitrate (bit/s) | audioSampleRate | Canais | Audio-only? | isDrc bruto → parser | Parser / seleção / acesso |
|---|---:|---|---|---:|---:|---:|---|---|---|
| TV / TVHTML5 | 18 | video/mp4 | avc1.42001E, mp4a.40.2 | 84376 / 84322 | 22050 | 2 | Não | ausente → false | Aceito; escolhido; mídia OK |
| TV / TVHTML5 | 140 | audio/mp4 | mp4a.40.2 | 131079 / 129583 | 44100 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| TV / TVHTML5 | 249 | audio/webm | opus | 64337 / 51365 | 48000 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| TV / TVHTML5 | 250 | audio/webm | opus | 82030 / 67958 | 48000 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| TV / TVHTML5 | 251 | audio/webm | opus | 149858 / 134520 | 48000 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| WEB | 140 | audio/mp4 | mp4a.40.2 | 131079 / 129583 | 44100 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| WEB | 249 | audio/webm | opus | 64337 / 51365 | 48000 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| WEB | 250 | audio/webm | opus | 82030 / 67958 | 48000 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| WEB | 251 | audio/webm | opus | 149858 / 134520 | 48000 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| MWEB | 18 | video/mp4 | avc1.42001E, mp4a.40.2 | 84376 / 84322 | 22050 | 2 | Não | ausente → false | Aceito; HTTP 200; não escolhido |
| MWEB | 140 | audio/mp4 | mp4a.40.2 | 131079 / 129583 | 44100 | 2 | Sim | ausente → false | Aceito; não escolhido; mídia HTTP 403 |
| MWEB | 249 | audio/webm | opus | 64337 / 51365 | 48000 | 2 | Sim | ausente → false | Aceito; não escolhido; mídia HTTP 403 |
| MWEB | 250 | audio/webm | opus | 82030 / 67958 | 48000 | 2 | Sim | ausente → false | Aceito; não escolhido; mídia HTTP 403 |
| MWEB | 251 | audio/webm | opus | 149858 / 134520 | 48000 | 2 | Sim | ausente → false | Aceito; escolhido; mídia HTTP 403 |
| MWEB | 599 | audio/mp4 | mp4a.40.5 | 32458 / 30863 | 22050 | 2 | Sim | ausente → false | Aceito; codec fora de FormatInfo, excluído pelo seletor |
| MWEB | 600 | audio/webm | opus | 45286 / 34878 | 48000 | 2 | Sim | ausente → false | Aceito; não escolhido; mídia HTTP 403 |
| ANDROID | 18 | video/mp4 | avc1.42001E, mp4a.40.2 | 84376 / 84322 | 22050 | 2 | Não | ausente → false | Aceito; escolhido; mídia OK |
| ANDROID | 139 | audio/mp4 | mp4a.40.5 | 50498 / 48871 | 22050 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| ANDROID | 140 | audio/mp4 | mp4a.40.2 | 131079 / 129583 | 44100 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| ANDROID | 249 | audio/webm | opus | 64337 / 51365 | 48000 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| ANDROID | 251 | audio/webm | opus | 149858 / 134520 | 48000 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| ANDROID | 599 | audio/mp4 | mp4a.40.5 | 32458 / 30863 | 22050 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| ANDROID | 600 | audio/webm | opus | 45286 / 34878 | 48000 | 2 | Sim | ausente → false | Descartado: sem URL utilizável |
| IOS | 139 | audio/mp4 | mp4a.40.5 | 50498 / 48871 | 22050 | 2 | Sim | ausente → false | Aceito; codec fora de FormatInfo, excluído pelo seletor |
| IOS | 140 | audio/mp4 | mp4a.40.2 | 131079 / 129583 | 44100 | 2 | Sim | ausente → false | Aceito; escolhido; playback OK |


WEBEMBEDDED, TVHTML5_SIMPLY, ANDROID_MUSIC e ANDROID_VR não retornaram entradas de áudio, portanto não há itags a enumerar. Ausência de streamingData numa resposta bloqueada não prova ausência desses encodes no catálogo. IOS não anunciou WebM/Opus; anunciou somente 139 e 140 com áudio. Nesta resposta ANDROID não anunciou 250. Não houve itag 141 nas respostas observadas.

### Distinção A / B / C e falha posterior de acesso

- **A — não fornecido ao client:** IOS não recebeu Opus; os clients com status bloqueado não chegaram a fornecer formatos. Isso não permite generalização para outra requisição/conta/data.
- **B — fornecido, mas descartado:** TV e WEB receberam metadados de 140, 249, 250 e 251, porém sem url e sem signatureCipher contendo URL. O parser original os descartou no primeiro teste de extração. Portanto, os encodes melhores não estavam ausentes dos metadados, mas faltava o meio de acesso que esse plugin suporta. É compatível com resposta SABR; não foi provado que implementar SABR sozinho resolveria o acesso. Não há base para simplesmente remover a validação do parser.
- **C — extraído, mas não escolhido:** MWEB aceitou 140/249/250/251/600 e escolheu corretamente 251 segundo sua prioridade WebM/Opus e bitrate. 140 perde por categoria, e 249/250/600 por bitrate. MWEB 599 e IOS 139 foram aceitos na extração, mas mp4a.40.5 não é reconhecido por FormatInfo, ficando fora da seleção. IOS escolheu 140. Não houve caso de um formato superior acessível ser preterido em favor do 18 pelo seletor.
- **D — extraído e escolhido, mas mídia negada:** MWEB 251 falhou HTTP 403 depois da resolução por yt-cipher. Testes individuais confirmaram o mesmo em 140/249/250/600. O itag 18 desse client permaneceu acessível, mas o algoritmo não faz fallback entre itags nessa situação; trocar apenas para MWEB não resolve.

### yt-cipher, OAuth e passthrough

MWEB usou yt-cipher com sucesso para obter uma URI resolvida não vazia para 18, 140, 249, 250, 251 e 600. O 18 abriu; os audio-only reconhecidos retornaram 403 ao ler a mídia. Isso comprova integração funcional com o serviço, mas não comprova que a assinatura/autorizações de cada URL fossem suficientes: 403 não identifica sozinho a causa, e não é prova de exigência de PO token. Nenhum token novo foi criado/injetado.

IOS não precisa de OAuth para essa faixa e a implementação não injeta OAuth nesse client. TV continuou usando OAuth. IOS também não requer decifrar a URL de mídia (requirePlayerScript=false); a configuração global de yt-cipher foi preservada, e o carregamento de formatos ainda passa por getCachedPlayerScript nesse snapshot. Não há motivo para remover nenhum dos dois serviços.

O Opus MWEB anunciado tinha 48.000 Hz e 2 canais, bitrate=149858 e averageBitrate=134520 bit/s. Como a mídia foi negada antes do primeiro pacote, tamanho/duração dos frames não foram medidos. Logo, não é possível declarar compatibilidade integral nem passthrough. O probe MWEB entregou zero frames e zero pacotes observados pelo OpusPacketRouter.

IOS 140 é AAC-LC: houve decode em PCM 44.100 Hz/2 canais/1024 amostras, resampling e encode para DISCORD_OPUS (48.000 Hz, 2 canais, 960 amostras/20 ms). Foram consumidos 500 frames, volume 100 e sem filtros. TV entregou os mesmos 500 frames de saída, com entrada AAC/SBR de 2048 amostras. Não houve passthrough em nenhum playback bem-sucedido; AAC de maior bitrate continua sendo a melhoria concreta de fonte.

Mídia IOS completa: 3.696.606 bytes; MP4 fragmentado com somente uma trilha de áudio; AudioSpecificConfig começa em 1210 (object type 2, AAC-LC); 44.100 Hz, 2 canais, 9.830 samples. Soma dos payloads mdat: 3.652.351 bytes; duração mdhd: 228,214444 s; estimativa do áudio sem overhead de container: 128.032,25 bit/s. SHA-256: b48111059744d2739c7797f36dce12ba5c0ab3a74407b9e73c3b178b04e8d914. O averageBitrate anunciado de 129.583 bit/s não foi apresentado como uma medição de payload.

### Resolução por entrada: URL/ID, ytmsearch e Spotify

| Entrada testada na API real do Lavalink | Resultado | videoId efetivamente resolvido |
|---|---|---|
| ID direto ViOzYSYWCMM | Track YouTube, Ado - Topic | ViOzYSYWCMM |
| URL pública direta desse vídeo | Track YouTube, Ado - Topic | ViOzYSYWCMM |
| ytmsearch:Ado New Genesis | Primeiro resultado Ado / gravação de estúdio | ViOzYSYWCMM |
| spsearch:Ado New Genesis | loadType=error, falha relacionada a access token Spotify | Nenhum |
| Link Spotify: track 7aEoox8i9HfxTUUdWhlXec | loadType=error, mesma categoria de falha | Nenhum |
| Link Spotify: track 6A8NfypDHuwiLWbo4a1yca | loadType=error, mesma categoria de falha | Nenhum |

Os links Spotify correspondem a publicações de New Genesis por Ado no catálogo público: [single](https://open.spotify.com/track/7aEoox8i9HfxTUUdWhlXec), [álbum](https://open.spotify.com/track/6A8NfypDHuwiLWbo4a1yca). Não se presume equivalência de master/ISRC apenas pelo título. O LavaSrc não chegou a produzir metadados/ISRC ou uma faixa espelhada nestes testes; portanto, **a comparação Spotify → ISRC → videoId ficou bloqueada**, e nenhum videoId foi inventado. A resposta HTTP da API Lavalink foi 200, mas o loadType era error, não sucesso de carregamento.

Os providers configurados continuam ytsearch com ISRC entre aspas, depois ytmsearch por QUERY, depois ytsearch por QUERY. Sem resolver Spotify não se pode dizer qual provider teria vencido. Os três caminhos YouTube convergiram para o mesmo ID, portanto o A/B de clients acima é aplicável à fonte desse resultado; não houve A/B auditivo Discord entre comandos do bot. Outros resultados ytmsearch incluíam gravações ao vivo e foram excluídos.

### Conclusão objetiva e proposta permanente — não aplicada

1. **Melhor fonte efetivamente acessível: IOS / itag 140 / AAC-LC, ~128 kb/s de áudio**, comparada ao HE-AAC/SBR ~48 kb/s de TV. É uma melhora objetiva de fonte; não foi medida preferência auditiva no Discord.
2. TV ficou em 18 porque os formatos melhores anunciados não tinham URL utilizável e foram descartados antes do seletor. Não foi uma preferência de getBestFormat por áudio de baixa qualidade.
3. Opus 251 foi extraído em MWEB (~134,5 kb/s averageBitrate), mas não reproduzido: 403. AAC 140 de maior fidelidade foi obtido integralmente e reproduzido com IOS.
4. **Não houve passthrough Opus.** O sucesso de IOS envolve recodificação e ainda elimina a fonte de ~48 kb/s desse teste.
5. **Menor mudança no application.yml: inserir IOS antes de TV**, mantendo WEB com playback=false, MUSIC, OAuth e yt-cipher. O playback usa o primeiro client que funciona, não compara a qualidade entre todos; colocar IOS depois de TV manteria o problema enquanto TV conseguir reproduzir.

Proposta mínima, somente após as conclusões acima:

```yaml
plugins:
  youtube:
    clients:
      - IOS
      - TV
      - WEB
      - MUSIC
```

O restante do YAML permanece como está. Se a intenção também for preservar estritamente o roteamento atual de busca/metadados, adicionar em clientOptions.IOS: playback: true, searching: false, videoLoading: false, playlistLoading: false. Essas opções adicionais não são necessárias para habilitar o áudio IOS, mas evitam que IOS passe a atender operações que antes eram de WEB/MUSIC. A alternativa mínima de uma linha pode afetar essas operações e não foi testada como configuração completa da Mahiron.

Não foi aplicada alteração permanente. Resta o A/B auditivo no Discord, a verificação após eventual configuração de produção e o caminho Spotify/ISRC, atualmente impedido pela falha do LavaSrc antes da resolução. Sucesso de uma faixa nesta sessão não garante disponibilidade futura ou acesso a faixas restritas com IOS.

Fontes de implementação: [ClientProviderV4](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/plugin/src/main/java/dev/lavalink/youtube/plugin/ClientProviderV4.java), [StreamingNonMusicClient](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/common/src/main/java/dev/lavalink/youtube/clients/skeleton/StreamingNonMusicClient.java), [TrackFormats](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/common/src/main/java/dev/lavalink/youtube/track/format/TrackFormats.java), [IOS](https://github.com/lavalink-devs/youtube-source/blob/b33460b38ad13b5cd07da75e46444397cf0ea2df/common/src/main/java/dev/lavalink/youtube/clients/Ios.java). Cópias dessas fontes e fontes Lavaplayer da versão instalada foram examinadas localmente. Ferramentas temporárias em test/audio-ab, pasta ignorada pelo Git; nenhum JAR de produção foi substituído.


## Correção permanente aplicada na configuração — 08/09/2026

Após autorização, foi aplicada em lavalink/application.yml a configuração baseada no A/B: clients na ordem IOS, TV, WEB, MUSIC. IOS ficou restrito ao playback/carregamento de formatos por clientOptions.IOS: playback=true, searching=false, videoLoading=false e playlistLoading=false. Essas opções são suportadas por ClientOptions no snapshot b33460b38ad13b5cd07da75e46444397cf0ea2df examinado.

A prioridade de playback configurada passa a ser IOS → TV, com TV preservado como fallback quando IOS falhar e o mecanismo do youtube-source permitir a tentativa seguinte. WEB permanece com playback=false para busca/metadados; MUSIC/WEB_REMIX permanece disponível para busca e não suporta format loading. MWEB não foi adicionado.

OAuth, refresh token, remoteCipher/yt-cipher, snapshot, Lavalink, LavaSrc/Spotify, qualidade Opus 10, resampling HIGH e todo o código Node permaneceram inalterados. Não foram adicionados filtros, EQ ou bass boost. A verificação estática confirmou que as únicas mudanças no YAML foram a inclusão de IOS na lista e suas opções por client.

Lavalink e bot não foram executados nem reiniciados nesta aplicação. A configuração foi gravada em disco; sua ativação e validação em produção ficam para a próxima inicialização autorizada. As evidências e limitações anteriores foram preservadas; as menções acima a “não aplicada” descrevem o estado histórico anterior a esta seção.

## Continuação: Opus, HTTP 403 e passthrough — 09/09/2026

**Resultado novo: MWEB + PO token temporário vinculado ao vídeo entregou o itag 251 completo, sem 403. O passthrough foi comprovado no Lavaplayer e instrumentado no Lavalink 4.2.2 real. A configuração permanente continua IOS → TV: a experiência ainda não demonstra seleção estável de 251 nem renovação automática de tokens para outras faixas.** Esta seção atualiza as conclusões históricas sobre a impossibilidade de acessar Opus; não apaga os testes anteriores.

Todos os testes usaram `ViOzYSYWCMM`. Mantidos youtube-source b33460b38ad13b5cd07da75e46444397cf0ea2df, Lavaplayer 2.2.6, Lavalink 4.2.2 e LavaSrc 4.8.1. Evidência estruturada: [AUDIO-QUALITY-OPUS-EVIDENCE.json](AUDIO-QUALITY-OPUS-EVIDENCE.json). Os eventos enumeram os formatos, decisões do parser, seleção e resultados de mídia sem URLs, tokens ou signatures. Instrumentação e dependências de teste ficam em `test/audio-opus`, ignorado pelo Git; nenhum JAR de produção foi substituído.

### Comparação de fontes e clients

Bitrates abaixo são do áudio, não do vídeo multiplexado. “DRC ausente” significa campo não enviado pelo YouTube e interpretado como false pelo plugin; não prova ausência de processamento no master.

| Fonte/client | Formato | Codec | Bitrate | Sample rate | Canais | DRC | Audio-only | Reproduzível nesta sessão | Reencode? | Passthrough? | Resultado |
|---|---|---|---|---|---|---|---|---|---|---|---|
| TV / TVHTML5 com OAuth | 18 | HE-AAC/SBR real | ~48,0 kb/s de áudio | JSON 22.050; decoder 44.100 Hz | 2 | Ausente | Não | Sim | Sim | Não | HTTP 200; 30 s de áudio |
| IOS | 140 | AAC-LC | ~128,0 kb/s medidos; bitrate 131079 / averageBitrate 129583 | 44.100 Hz | 2 | Ausente | Sim | Sim | Sim | Não | HTTP 200; permanece opção de produção |
| MWEB sem PO token | 251 | Opus | bitrate 149858 / averageBitrate 134520 | 48.000 Hz | 2 | Ausente | Sim | Não integralmente | Não chegou ao decoder no fluxo normal | Não no fluxo normal | HTTP 403 na requisição normal; alguns ranges parciais funcionaram |
| MWEB + PO token temporário | 251 | Opus | Payload completo 131.689 bit/s; metadados como acima | 48.000 Hz | 2 | Ausente | Sim | Arquivo completo e teste Lavalink funcionaram; seleção variável entre consultas | Não quando 251 foi selecionado | Sim | HTTP 200; 3.837.900 bytes completos |
| WEB | Nenhum utilizável | — | — | — | — | — | — | Não | — | — | Metadados de áudio sem URL utilizável; descartados |
| ANDROID | 18 | HE-AAC/SBR, conforme medição anterior do mesmo encode | ~48 kb/s | JSON 22.050 Hz | 2 | Ausente | Não | Abertura de mídia OK | Esperado; não repetido como playback completo | Não | Sem vantagem sobre TV |
| ANDROID_MUSIC / ANDROID_VR | Nenhum | — | — | — | — | — | — | Não | — | — | LOGIN_REQUIRED |
| WEB_EMBEDDED_PLAYER | Nenhum | — | — | — | — | — | — | Não | — | — | ERROR |
| TVHTML5_SIMPLY | Nenhum | — | — | — | — | — | — | Não | — | — | UNPLAYABLE |
| MUSIC / WEB_REMIX | Não suporta format loading | — | — | — | — | — | — | Busca somente | — | — | Controle de capacidade; não tratado como client de playback |

MWEB anunciou Opus 249/250/251/600 e AAC 140. Nos testes com PO token, os audio-only reconhecidos abriram com sucesso; somente 251 foi baixado integralmente para esta comparação. Sem PO token, a abertura normal dos audio-only reconhecidos falhou. O parser também extrai 139/599 quando presentes, mas o codec mp4a.40.5 não é reconhecido por FormatInfo para escolha. IOS anunciou 139/140, sem Opus. Detalhes por formato — inclusive contentLength, audioQuality, bitrate, averageBitrate e motivo de descarte — estão nos eventos offered/extracted (accepted e reason) da evidência.

O 251 tem contentLength 3837900 e AUDIO_QUALITY_MEDIUM; o 140 tem contentLength 3696606 e AUDIO_QUALITY_MEDIUM. O 251 completo tem SHA-256 `b1fbd16138d4c286d4054f2b27e6e6c9a7aff7070879ba099e3559d23d4f4302`, igual à resposta completa obtida pela API de streaming do Lavalink temporário.

### Por que havia HTTP 403

O yt-cipher retornou sucesso antes dos erros de mídia; resolver n/signature não fornece, por si só, autorização PO para o CDN. As requisições MWEB Innertube e mídia usaram a mesma categoria de User-Agent (Apache HttpClient). Não havia Origin, Referer, cookies, OAuth ou visitor header nessas requisições. A autenticação do remote cipher estava presente somente na chamada ao serviço local. Não foram registrados valores dos headers sensíveis. As URLs observadas estavam dentro da validade e continham o mesmo IP entre as requisições de mídia; isso não demonstra equivalência completa de contexto/session binding.

Mantendo a URI resolvida durante a bateria de headers/ranges: o range integral em query, tanto até contentLength quanto até contentLength−1, falhou 403. Remover range também falhou. Range parcial de 4 KiB funcionou tanto por query (200) quanto por header (206); Origin/Referer não mudaram esse resultado. Prefixos de 64 KiB, 256 KiB e 1 MiB e um trecho a partir de 1 MiB abriram; o trecho final e o range integral por header falharam 403. Portanto, uma leitura inicial ou mudar somente o tipo de Range não demonstrava acesso completo e não resolvia o problema.

Foi testado o mecanismo PO documentado pelos projetos: provider independente `Brainicism/bgutil-ytdlp-pot-provider` 2.0.0, commit 37169ee2656e08c5c2e5dc9df4c598c0cb4c88a8, instalado exclusivamente na pasta de testes. O token foi gerado para este videoId e mantido apenas em memória/ambiente dos processos temporários. Não foi usado o gerador antigo deprecated. Não foram instalados FFmpeg nem componentes no projeto Node de produção.

Com PO token, a requisição integral normal do youtube-source passou a retornar 200; o arquivo foi obtido completo tanto pelo probe quanto pelo Lavalink. Isso é evidência forte de autorização PO ausente/insuficiente como causa do bloqueio observado, consistente com a [documentação de PO tokens do yt-dlp](https://github.com/yt-dlp/yt-dlp/wiki/PO-Token-Guide). Não é prova de que todo 403 tenha essa causa: as consultas com token geraram novas URLs/contextos, e não foi isolada cada variável interna do YouTube. O provider permite [uso independente com content binding](https://github.com/Brainicism/bgutil-ytdlp-pot-provider); essa geração não é uma função do yt-cipher instalado.

No snapshot instalado, MWeb herda a transformação de URI de Web e recebe o PO token estático ali. A API pública e a configuração temporária `pot` funcionaram no teste, embora o README documente suporte PO para WEB/WEBEMBEDDED e não prometa integração dinâmica MWEB. Configurar um token estático desta faixa não implementa geração por vídeo, expiração, renovação nem consistência de visitor/context.

**Limite de estabilidade observado:** no probe fullplay com PO token, a consulta preliminar escolheu 251, mas o carregamento feito novamente pelo player recebeu os formatos audio-only sem URL utilizável e reproduziu 18. A instrumentação real mostrou decoder AAC/SBR e zero pacotes no roteador Opus. Não se deve atribuir o “best=251” preliminar ao áudio efetivamente reproduzido. Esse é o caso B (metadados presentes, acesso ausente e descarte), seguido da escolha do único formato restante; não é C (seletor preterindo um 251 utilizável). Um MWEB antes de IOS poderia regressar silenciosamente para 18, sem acionar fallback por erro. A razão da variação de resposta não foi isolada.

TV com OAuth continuou no 18 pelo mesmo descarte de formatos melhores sem URL, não porque getBestFormat prefira AAC de baixa fidelidade. O refresh token existente no log local foi usado somente em memória, com autorização explícita; OAuth e sua configuração não foram removidos ou modificados. IOS/MWEB não suportam OAuth na implementação examinada e não precisaram dele nesta faixa. O yt-cipher permaneceu integrado nos testes MWEB.

### Passthrough comprovado e custo de processamento

O arquivo 251 completo produziu **11.412 frames, 228,24 s, 3.757.091 bytes de payload Opus, média 131.689,13 bit/s**. Os 11.412 pacotes de saída foram idênticos aos de entrada. A instrumentação do OpusPacketRouter confirmou 48 kHz, 2 canais, 960 amostras/20 ms e ausência de decoder. Nos primeiros 30 s, o payload foi 137.428,27 bit/s. Esses números não incluem overhead WebM, RTP, criptografia ou rede.

Foi iniciada apenas uma instância temporária do Lavalink 4.2.2 na porta 2334, com os mesmos JARs, configuração copiada e PO token via variáveis de ambiente. A API de streaming devolveu o 251 completo com HTTP 200. O player carregou ViOzYSYWCMM, selecionou efetivamente 251 e a instrumentação Java em memória confirmou passthrough, volume 100, filterFactory null e pelo menos 200 pacotes bufferizados. **Não havia conexão de voz: posição 0 e connected=false.** Esse teste prova a seleção/rota dentro do Lavalink, não reprodução integral pelo Discord. A prova integral vem do consumo local do mesmo arquivo no Lavaplayer.

O harness tentou interpretar o DELETE de resposta vazia como JSON e registrou SyntaxError depois da coleta. Seu indicador inicial de encerramento também ignorava signalCode. Os registros originais foram preservados, o harness foi corrigido e uma verificação independente confirmou porta 2334 fechada. O yt-cipher temporário de nossa propriedade foi encerrado após validação de PID/executável/horário; nenhuma porta 2333/2334/8001 permaneceu aberta ao concluir.

Condições verificadas no [OpusPacketRouter 2.2.6](https://github.com/lavalink-devs/lavaplayer/blob/2.2.6/main/src/main/java/com/sedmelluq/discord/lavaplayer/container/common/OpusPacketRouter.java) e AudioPipelineFactory locais: o formato Opus de entrada deve corresponder ao DISCORD_OPUS de saída — 48 kHz, estéreo, 960 amostras — com volume 100 e filterFactory null. Demux de WebM/Matroska ou Ogg pode entregar esses pacotes ao roteador; extensão ou codec nominal isoladamente não provam passthrough. Diferença de formato, volume ou filtros exige processamento. Não há resampling no caminho compatível; opusEncodingQuality 10 e resamplingQuality HIGH só atuam quando existe processamento correspondente.

| Pipeline medido | Duração de áudio | CPU observada | Evidência |
|---|---|---|---|
| A: arquivo IOS AAC → PCM → Opus | 30 s | 3171,875 ms de processo | 1500 frames; saída 99.201,87 bit/s |
| B: controle Opus → decoder/resampling → encoder | 30 s por repetição | 1593,75–1625 ms de thread | Decoder criado; 1500 frames; pacotes recodificados |
| C: controle Opus compatível → passthrough | 30 s por repetição | 0–15,625 ms de thread | 1500/1500 pacotes idênticos; sem decoder |
| C: arquivo YouTube 251 completo → passthrough | 228,24 s | 968,75 ms de processo | 11.412/11.412 pacotes idênticos |

B/C de controle usam os mesmos pacotes gerados localmente a partir do AAC; B declara entrada 24 kHz para forçar decode/resampling. É um controle do roteador, não uma comparação auditiva de fontes nem a configuração proposta. CPU de thread e processo têm escopos diferentes; os valores próximos de zero refletem também resolução do relógio. Não se deduz um multiplicador exato de economia do serviço inteiro. Os testes de rede de 30 s produziram ~99,2 kb/s na saída IOS e ~99,0 kb/s na saída TV; bitrate semelhante de saída não recupera a informação perdida na fonte TV.

### O que chega ao Discord e recomendação permanente

O bot estava desconectado. Portanto, **não foi medido bitrate efetivamente recebido no Discord**, nem foi feito A/B auditivo em voz. O que foi medido é o payload de saída do Lavaplayer: ~99,2 kb/s após transcodificar IOS nos primeiros 30 s, contra 131,7 kb/s médios do 251 completo preservado. A consulta somente leitura encontrou três canais de voz configurados em 64.000 bit/s, nenhum ativo para o bot.

Na implementação instalada, lavalink-client controla o player e não codifica áudio. O provider do Lavalink encaminha os frames; a criação do encoder nativo define complexidade, mas não chama OPUS_SET_BITRATE. Não foi encontrada opção YAML oficial nessa versão para fixar bitrate de saída; opusEncodingQuality 10 é complexidade, não 128/160 kbps. O bitrate do canal não aparece como ajuste automático desse encoder. As [exigências de voz do Discord](https://docs.discord.com/developers/topics/voice-connections) e o [campo bitrate do canal](https://docs.discord.com/developers/resources/channel) não demonstram, sozinhos, que o servidor recodifique esse payload do bot para 64 kb/s. O eventual gargalo downstream permanece não medido; precisa de teste de voz/recepção autorizado e ativo.

Respostas finais:

1. Melhor fonte obtida tecnicamente: MWEB 251 com PO token temporário, completo e com passthrough. Melhor opção permanente já funcional: IOS 140, enquanto seleção/renovação MWEB não forem robustas.
2. Sim, 251 sem 403, completo, pelo probe e API real do Lavalink.
3. Evidência favorece autorização PO ausente/insuficiente para mídia; cipher bem-sucedido não a substitui. Headers/Range sozinhos não resolveram. Não foi provada uma causa única para qualquer 403 futuro.
4. Sim: identidade de todos os pacotes no arquivo completo e roteador sem decoder no Lavalink temporário. Não houve transmissão Discord nesse teste.
5. Bitrate recebido no Discord não medido. Saída local: IOS ~99,2 kb/s em 30 s; 251 ~131,7 kb/s na faixa completa.
6. Gargalo Discord não demonstrado. Os canais indicam 64 kb/s, mas não há captura de recepção que comprove limitação/transcodificação.
7. Menor alteração permanente recomendada agora: **nenhuma**. Preservar clients IOS, TV, WEB, MUSIC; playback IOS → TV; IOS apenas playback e WEB playback=false. Promover MWEB com token estático desta faixa não atende à estabilidade exigida. O próximo trabalho seria integrar geração/renovação PO por vídeo e evitar fallback silencioso para 18, validando múltiplas consultas/faixas; isso excede uma troca simples de prioridade no YAML deste snapshot.
8. Produção IOS ainda faz um ciclo adicional com perdas: AAC → PCM/resampling → Opus. No caminho 251 comprovado, Lavaplayer não adicionou transcodificação com perdas; o Opus já é uma codificação com perdas feita upstream pelo YouTube. O processamento posterior no Discord não foi observado.

O SHA-256 de `lavalink/application.yml` permaneceu `001f4a10514359d8ca54a237b3fac3ae0278ba790f64af18a3061c9e2cbc0599`, igual ao início desta continuação. Nenhuma alteração permanente em configuração, código Node, dependências de produção, OAuth, remoteCipher, versões ou filtros. O bot não foi iniciado. As limitações anteriores de Spotify/LavaSrc/ISRC continuam históricas e não foram resolvidas nem reinterpretadas como sucesso nesta rodada.
