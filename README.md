# Financas do Casal

Aplicativo web de controle financeiro para duas pessoas, com rateio
proporcional a renda de cada uma.

## O que faz

- Rateia despesas compartilhadas pela proporcao da renda
- Separa despesas individuais por responsavel
- Apura compras de cartao e calcula quem transfere quanto
- Acompanha Flash (vale-refeicao) e gasto com alimentacao
- Metas, reserva de emergencia e objetivos

## Tecnologia

- HTML, CSS e JavaScript puro, sem build e sem framework
- Firebase Firestore para sincronizacao e Authentication para acesso
- localStorage como alternativa offline

## Acesso

Aplicacao privada. Requer login em conta autorizada. A configuracao do
Firebase e informada no proprio app e fica no armazenamento local do
aparelho; as regras de seguranca do Firestore restringem a leitura e a
escrita aos usuarios autorizados.

## Estrutura

    index.html              interface e estilos
    manifest.webmanifest    metadados de instalacao
    src/app.js              estado, render e eventos
    src/core.js             calculos e formatacao
    src/firebase.js         autenticacao e sincronizacao
    src/gate.js             trava de acesso