# Financas do Casal - Rodrigo & Brenda

App de controle financeiro com rateio proporcional a renda.

## Stack
- HTML + CSS + JavaScript puro (sem build, sem framework)
- Firebase (Firestore + Authentication)
- localStorage como fallback offline

## Como rodar localmente
1. Abrir a pasta no VS Code
2. Instalar a extensao Live Server
3. Botao direito em index.html > "Open with Live Server"

NAO abra o index.html direto pelo explorador (file://).
O Firebase Auth exige http/https - use localhost.

## Estrutura
- index.html      -> aplicacao completa
- src/            -> modulos JS (apos refatoracao)
- styles/         -> CSS (apos refatoracao)

## Seguranca
A config do Firebase fica visivel no navegador por design.
O que protege os dados e o login + as regras do Firestore.
Nunca commitar senhas ou chaves privadas.
