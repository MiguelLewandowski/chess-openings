# Diagnóstico de aberturas (Lichess e Chess.com)

## Objetivo
Isca grátis: o visitante digita o usuário público do Lichess ou do Chess.com e vê onde perde
pontos nas aberturas, com o curso do catálogo que cobre cada fraqueza.

## Entrada
- Plataforma (`lichess` | `chesscom`) e nome de usuário público (`[A-Za-z0-9_-]{2,30}`).
- Últimas 200 partidas valendo rating (20 a 300, configurável); blitz, rápidas e clássicas
  (no Chess.com, "clássica" = daily). Sem login.

## Métricas por abertura e cor
- Abertura = família (Lichess: nome antes de ":"; Chess.com: nome do ECOUrl até Defense/Opening/
  Game/Gambit/Attack/System).
- Partidas, vitórias, empates, derrotas; pontuação = (V + E/2) / n.
- Esperado pelo Elo: E = 1 / (1 + 10^((R_adv − R_jogador)/400)) por partida, média no grupo.
- Desvio-padrão ≈ √Σ E(1−E); z = (pontos − esperado) / dp; margem de 95% = 1,96·dp/n.
- Avaliação da engine depois do 10º lance (só Lichess, partidas analisadas; mínimo de 3).
- Linha típica: lances que pelo menos metade das partidas do grupo compartilha (até 16 meios-lances).

## Pontos fracos
- Grupo com n ≥ 8, pontos abaixo do esperado e z ≤ −1; ordenados pelos pontos perdidos; até 3.
- Confiança: |z| ≥ 2 alta, ≥ 1 moderada, abaixo disso "cabe no acaso".

## Recomendação
- Curso da mesma cor do aluno cujo início comum das linhas (até 6 meios-lances) é o começo de
  pelo menos metade das partidas da fraqueza; o que cobre mais partidas vence.
- Onde sai da linha: primeiro lance do próprio jogador fora da árvore de linhas do curso (o mais
  frequente). Lance do adversário fora do curso não conta.
- Sem curso: "Ainda não temos curso para esta abertura."

## Privacidade e limites
- Só dados públicos; nada no banco; cache em memória de 10 min.
- API: 5 diagnósticos/min por endereço (`@Throttle`). Plataformas: uma requisição por vez,
  timeout de 30 s, pausa de 60 s depois de um 429, User-Agent com o nome do app (sem e-mail).
