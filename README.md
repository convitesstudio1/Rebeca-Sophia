# Convite digital — Rebeca Sophia

Convite vertical com arte em camadas independentes, abertura interativa por raspagem, animações de entrada, transições mágicas, confirmação pública de presença e painel privado da anfitriã.

## Camadas e assets

A arte principal é composta no navegador por imagens independentes: background.webp (fundo floral), sapatinhos-pequenos.webp, textos.webp, bailarina-pequena.webp e palco.webp. As versões maiores da bailarina e dos sapatinhos aparecem nas páginas internas e nas transições. As duas imagens do puzzle são apenas uma composição auxiliar da abertura interativa; não substituem as camadas do convite.

## Dados

- Rebeca Sophia — 2 aninhos
- Data e horário da arte de referência: 01/01/2027 às 16h30
- Local: a confirmar
- Roupa: 2 a 3 anos
- Calçado: número 23

## Supabase independente

Este convite usa o projeto Supabase Rebeca-Sophia, separado do projeto Hadassa.

1. No SQL Editor, execute todo o arquivo supabase/schema.sql.
2. Em Authentication → Users, crie um usuário com o e-mail interno ana@rebeca-sophia.test.
3. Marque Auto Confirm User e defina a senha fornecida à anfitriã.
4. Depois de criar o usuário, execute o INSERT comentado no final de supabase/schema.sql para vincular o ID à anfitriã Ana.
5. Desative os novos cadastros públicos em Authentication → Sign In / Providers. Os convidados continuam podendo confirmar presença sem conta.
6. A anfitriã entra usando o nome de usuário Ana e a senha cadastrada.
7. A Project URL e a chave publishable estão configuradas em config.js. Nunca coloque uma chave secret ou service_role no repositório.

O e-mail interno é apenas um identificador de login do Supabase; não é usado para enviar mensagens.

## Segurança

- Convidados não precisam criar conta e podem inserir nome(s).
- O papel anon não pode ler a tabela de confirmações.
- Somente uma sessão autenticada vinculada a host_access pode consultar confirmações.
- Novos registros chegam ao painel em tempo real.
- Senhas não são armazenadas no código.
- O painel não permite editar ou apagar confirmações.

## Publicação

GitHub Pages publica a branch main pelo workflow em .github/workflows/pages.yml.

O local permanece como “A confirmar”. Quando for definido, atualize o texto e adicione o link de localização.
