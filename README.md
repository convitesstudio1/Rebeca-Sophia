# Rebeca Sophia — convite digital

Convite vertical e responsivo para os 2 aninhos de Rebeca Sophia. O projeto foi construído a partir da estrutura funcional do convite Hadassa, com identidade visual própria de bailarina e um backend Supabase independente.

## Dados do convite

- **Aniversariante:** Rebeca Sophia
- **Idade:** 2 aninhos
- **Data indicada na arte de referência:** 01 de janeiro de 2027
- **Horário indicado na arte de referência:** 16h30
- **Local:** ainda será confirmado
- **Roupa:** tamanho 2 a 3 anos
- **Calçado:** número 23

A data e o horário foram lidos da imagem `CONVITE PRONTO REFERENCIA.png` enviada junto com os assets. Se esses dados precisarem mudar, atualize `config.js` e a arte do convite.

## O que foi reaproveitado e o que mudou em relação a Hadassa

A análise do repositório Hadassa identificou uma aplicação estática de página única, com navegação entre telas, formulário de presença, painel do anfitrião, animações/transições, abertura interativa e Supabase Realtime.

Este projeto preserva a experiência central:

- Abertura interativa: o convidado remove a camada em tons de cinza para revelar a arte colorida. Há dica após alguns segundos, conclusão por três toques, por área revelada ou pelo botão de pular.
- Convite vertical, detalhes da festa, confirmação de presença e sugestões de presentes.
- Painel do anfitrião com contador, lista ordenada e atualizações em tempo real.
- Transições e animações leves, com suporte a `prefers-reduced-motion`.

A arte fornecida foi composta a partir das camadas do arquivo compactado: fundo, sapatinhos, textos, bailarina e palco. O repositório usa uma versão WebP otimizada da composição para reduzir o tempo de carregamento. O arquivo de referência original indicava 01/01/2027 às 16h30. Não havia vídeo nem trilha sonora de abertura no pacote de assets da Rebeca; por isso, a abertura foi adaptada para usar a própria arte, sem copiar mídia específica do convite Hadassa.

### Correção importante de segurança

No repositório Hadassa, a senha do anfitrião estava escrita no JavaScript público e a política do banco permitia leitura anônima das confirmações. Isso não protege uma lista de convidados.

No projeto Rebeca Sophia:

- O anfitrião entra com Supabase Auth (e-mail e senha); nenhuma senha administrativa é gravada no código do site.
- A tabela `host_access` autoriza explicitamente o usuário que pode consultar as confirmações.
- Convidados anônimos podem somente inserir uma confirmação válida.
- A leitura exige uma sessão autenticada e uma autorização em `host_access`.
- Não há permissões de edição ou exclusão de confirmações para os papéis usados pelo site.
- O projeto não reutiliza URL, chave, usuário ou banco de dados de Hadassa.

## Configuração do Supabase — conta e projeto separados

**Crie uma conta Supabase separada daquela utilizada no convite Hadassa.** Dentro dessa nova conta, crie um projeto exclusivo para Rebeca Sophia. O repositório está preparado, mas o backend permanece desconectado até que a nova conta/projeto e as chaves sejam configurados.

1. Entre em [Supabase](https://supabase.com/) e registre uma conta nova, separada da conta usada em Hadassa.
2. Crie um projeto novo, por exemplo `rebeca-sophia`. Guarde a senha do banco em local seguro.
3. No projeto novo, abra **SQL Editor** e execute todo o conteúdo de `supabase/schema.sql`.
4. Em **Authentication → Settings**, desative o cadastro público de novos usuários. O anfitrião será criado manualmente; convidados não precisam de conta.
5. Em **Authentication → Users**, crie o usuário do anfitrião com o e-mail e a senha que serão usados no painel.
6. Depois de criar o usuário, execute no SQL Editor o comando abaixo, substituindo o e-mail pelo e-mail exato do anfitrião:

```sql
insert into public.host_access (user_id)
select id
from auth.users
where lower(email) = lower('EMAIL_DO_ANFITRIAO')
on conflict (user_id) do nothing;
```

7. Em **Project Settings → API Keys**, copie a **Project URL** e a chave **Publishable** (ou `anon/public` em projetos antigos). Preencha `config.js`:

```js
export const SUPABASE_URL = "https://SEU-PROJETO.supabase.co";
export const SUPABASE_ANON_KEY = "SUA_CHAVE_PUBLISHABLE_OU_ANON";
```

Use somente a chave pública `publishable`/`anon` no navegador. **Nunca** coloque `service_role` ou `secret key` em `config.js`.

8. Faça commit de `config.js` no GitHub. A URL e a chave publicável não substituem as políticas RLS; a proteção da lista depende do SQL executado acima e da autorização do anfitrião.

### Teste de segurança recomendado

- Envie uma confirmação pelo formulário sem estar logado: deve funcionar.
- Tente consultar `confirmations` anonimamente: a leitura deve ser negada.
- Entre com o usuário autorizado: a lista deve carregar e receber novos registros em tempo real.
- Entre com outro usuário autenticado que não esteja em `host_access`: o painel deve recusar o acesso.

## Publicação no GitHub Pages

O repositório inclui `.github/workflows/pages.yml` para publicação pelo GitHub Actions.

1. No GitHub, abra **Settings → Pages** do repositório `Rebeca-Sophia`.
2. Em **Build and deployment → Source**, selecione **GitHub Actions**.
3. Faça push na branch `main`; o workflow publica o conteúdo automaticamente.
4. O endereço esperado é `https://convitesstudio1.github.io/Rebeca-Sophia/`.

O repositório de destino estava vazio e ainda não tinha GitHub Pages habilitado quando foi preparado. A seleção da fonte GitHub Actions precisa ser confirmada nas configurações do repositório.

## Atualizar o local quando for confirmado

Edite `config.js`:

```js
export const EVENT = Object.freeze({
  date: "01 de janeiro de 2027",
  time: "16h30",
  location: "NOME DO ESPAÇO — ENDEREÇO",
  mapsUrl: "https://maps.google.com/?q=ENDERECO"
});
```

Com `mapsUrl` preenchido, o link **Ver localização** aparece automaticamente. Enquanto o local estiver vazio, o site mostra **Local a confirmar** e não exibe um link de mapa fictício.

## Arquivos principais

- `index.html` — estrutura das telas e formulários.
- `styles.css` — identidade visual, responsividade, animações e acessibilidade.
- `app.js` — navegação, RSVP, autenticação, painel e Supabase Realtime.
- `puzzle.js` — abertura interativa com raspagem da camada monocromática.
- `config.js` — conexão do novo projeto Supabase e dados editáveis do evento.
- `supabase/schema.sql` — tabelas, RLS, permissões e publicação Realtime.
- `assets/convite.webp` — composição otimizada da arte enviada.
