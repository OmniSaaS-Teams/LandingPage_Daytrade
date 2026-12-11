# Site Daytrade

Site institucional, APIs, painel administrativo e blog no mesmo projeto Next.js.

## Recursos

- `/admin`: painel com login, resumo dos cadastros, filtros e status de atendimento.
- `/agenda`: login da equipe comercial, seleção do closer e reserva no Google Agenda.
- Cadastros de clientes, investidores, parceiros, WhatsApp e carreira salvos no SQLite.
- Currículos em armazenamento privado, com download autenticado e limite de 5 MB.
- Blog com categorias, capas existentes, editor de texto, rascunhos e publicação.
- Integração n8n por fila persistente, com até cinco tentativas e revisão pelo painel.
- `/admin/instagram`: configuração do usuário e token protegido, com sincronização automática da home.
- `/admin/acessos`: visualizações das páginas públicas, IPs distintos e acessos por IP e por página.
- `/admin/dados`: consulta de cadastros com indicadores, filtros e exportação em CSV.
- `/admin/extratos`: extratos, saldos e movimentações bancárias por empresa.
- Docker Compose com um único serviço para aplicação, SQLite e worker na mesma VPS.

## Publicação

Siga [o guia da VPS](docs/vps.md) para configurar `.env`, iniciar o Compose,
criar o primeiro administrador, instalar o proxy HTTPS e fazer backups.
Não há senha padrão nem cadastro público de administradores.

## Desenvolvimento

Requer Node 24 ou superior. Não é necessário instalar um servidor de banco.
Copie `.env.example` para `.env.local` se quiser configurar caminhos ou webhooks.

```sh
npm ci
npm run dev
```

O comando aplica migrações, abre `data/daytrade.sqlite` e inicia Next.js e worker
juntos. Os currículos ficam em `data/private`. Para produção sem Docker, execute
`npm run build` e `npm start`. Na VPS com Docker: `docker compose up -d --build`.

Crie o usuário com `npm run admin:user`, fornecendo `ADMIN_EMAIL` e
`ADMIN_PASSWORD` temporariamente no ambiente do processo. Não coloque senhas no Git.

## Consulta de dados no Admin

Em **Admin → Consulta de dados**, use os filtros de formulário, status e período
e busque por nome, e-mail ou telefone. O período usa o horário de Brasília e inclui
o último dia selecionado. **Baixar CSV** exporta todos os resultados da consulta,
com datas em UTC e separador ponto e vírgula.

O painel usa os cadastros do SQLite definido em `DATABASE_FILE` por padrão e
quando o esquema bancário de **Extratos** está configurado.
Para consultar cadastros em uma view PostgreSQL, deixe `ADMIN_REPORT_SCHEMA`
vazio e preencha estas variáveis em `.env.local` no
desenvolvimento ou em `.env` no Docker Compose e reinicie a aplicação. No Compose,
execute `docker compose up -d` para recriar o contêiner com o novo ambiente.

```dotenv
ADMIN_REPORT_DATABASE_URL=postgresql://usuario:senha@host:5432/banco?sslmode=verify-full
ADMIN_REPORT_VIEW=public.admin_submissions
```

Use uma conta com permissão de leitura apenas na view de consulta. Configure a
view no PostgreSQL com as colunas abaixo, usando aliases para adaptar os nomes
que já existem no banco. Use nomes de schema e view em minúsculas.

| Coluna | Tipo e conteúdo |
| --- | --- |
| `id` | `text`, identificador único e preenchido |
| `kind` | `text`, com `lead`, `investor`, `career`, `contact` ou `partner` |
| `status` | `text`, com `novo`, `em_atendimento`, `concluido` ou `arquivado` |
| `created_at` | `timestamptz`, data e hora de criação preenchidas |
| `name`, `email`, `phone` | `text`, dados de contato, com valores nulos permitidos |

## Extratos bancários no Admin

Para habilitar **Admin → Extratos** (`/admin/extratos`), configure
`ADMIN_REPORT_DATABASE_URL` e `ADMIN_REPORT_SCHEMA=extratos_bancarios` no ambiente
da aplicação. A conta configurada precisa de permissão de leitura em `extratos`,
`movimentacoes` e `extrato_movimentacoes`.

Selecione uma empresa para consultar e imprimir seus extratos, os saldos e as
movimentações vinculadas. A coluna **Checada** salva a conferência de cada
movimentação no SQLite da aplicação.

## Agenda comercial

Acesse `/agenda` diretamente. O login usa uma conta compartilhada da equipe,
configurada com `AGENDA_EMAIL` e `AGENDA_PASSWORD_HASH` no `.env.local` em
desenvolvimento ou no `.env` do Compose. Gere o hash da senha com Node 24,
a partir da raiz do repositório.

No PowerShell 7:

```powershell
$env:AGENDA_PASSWORD = Read-Host 'Senha da agenda' -MaskInput
try {
  node --input-type=module -e 'import { hashPassword } from "./src/lib/passwords.ts"; console.log(await hashPassword(process.env.AGENDA_PASSWORD));'
} finally {
  Remove-Item Env:AGENDA_PASSWORD
}
```

No Bash:

```sh
read -r -s -p 'Senha da agenda: ' AGENDA_PASSWORD
printf '\n'
AGENDA_PASSWORD="$AGENDA_PASSWORD" node --input-type=module -e 'import { hashPassword } from "./src/lib/passwords.ts"; console.log(await hashPassword(process.env.AGENDA_PASSWORD));'
unset AGENDA_PASSWORD
```

Copie o hash gerado para `AGENDA_PASSWORD_HASH` e reinicie a aplicação.
Trocar o e-mail ou o hash invalida as sessões existentes. Cada sessão dura até
oito horas e pode ser encerrada pelo botão **Sair**.

O fluxo do n8n foi reproduzido na página. Depois de entrar, selecione a Renata e
clique em **Consultar horários**. A disponibilidade e a reserva com os dados do
lead ficam no Google Agenda. Para cadastrar outros closers, adicione o nome e o
link da página de agendamento em `src/app/agenda/closers.ts`.

## Formulários e confirmação

Os formulários confirmam sucesso **depois de persistir os dados**, independentemente
da disponibilidade do n8n. Se o banco falhar, não confirmam o envio. Se houver webhook
configurado no momento do cadastro, uma tarefa de entrega é criada na mesma transação.
A fila e os anexos sobrevivem à atualização da aplicação.

| Rota | Cadastro | Webhook opcional |
| --- | --- | --- |
| `POST /api/leads` | Seja cliente | `N8N_LEAD_WEBHOOK_URL` |
| `POST /api/investor-leads` | Apresentação e simulador | `N8N_INVESTOR_WEBHOOK_URL` |
| `POST /api/careers` | Candidato e currículo | `N8N_CAREER_WEBHOOK_URL` |
| `POST /api/contacts` | Contato antes de abrir o WhatsApp | `N8N_CONTACT_WEBHOOK_URL` |
| `POST /api/partner-leads` | Parceiro Indicador | `N8N_PARTNER_WEBHOOK_URL` |

Todos os formulários usam o mesmo cliente HTTP, com timeout de 15 segundos (25 para
currículos) e tratamento de respostas inválidas. Cada envio possui um `Idempotency-Key`.
Se a resposta se perder após a gravação, tentar novamente com os mesmos dados e chave
retorna o mesmo protocolo, sem duplicar o contato, o currículo ou a tarefa do n8n.
Reutilizar a chave com outros dados retorna 409. A resposta de sucesso inclui `id`
e `createdAt`, definidos pelo servidor.

O [workflow inicial do n8n](docs/n8n.md) recebe payloads sem schema obrigatório,
organiza campos e preserva anexos. O JSON importável está em
`n8n/daytrade-recepcao-universal.json`; os cinco destinos podem usar a mesma URL.

O cadastro de parceiros tem categoria própria no admin. A migração
`003_submission_processing.sql` reclassifica os parceiros antigos, preservando os
demais dados, anexos, status e entregas. Os destinos de parceiros e WhatsApp são
independentes do webhook de clientes; nenhum é inferido do navegador. A API de
contatos retorna `whatsappUrl` somente após salvar o cadastro, com a mensagem e o
número de atendimento definidos no servidor.

O contrato comercial do n8n mantém `lead` e os metadados definidos no servidor:
empresa `001`/Daytrade, produto `10`/Antecipação de Recebíveis e campanha `1001`/Google Ads.
A campanha continua fixa; não é inferida da URL. Investidores mantêm as origens
`simulador_investimento` e `solicitar_apresentacao`. O destino antigo de staging
não é mais usado automaticamente. RH recebe multipart com os dados e `curriculo`.

As entregas são pelo menos uma vez: deduplique o `Idempotency-Key` no n8n. Configure
os destinos por ambiente e veja o status no detalhe do cadastro no painel.
O cadastro comercial no Leads2b é independente: a confirmação do site corresponde
à gravação no banco, não à captura no painel do Leads2b. O snippet continua ativo
nas páginas públicas em desktop e não é carregado ao abrir `/admin`.

O simulador do Investidor é calculado no backend e mantém as premissas ilustrativas preexistentes: CDI
hipotético de 11,25% a.a., fatores de 69%, 100% e 120%, composição anual, sem impostos
ou taxas e sem consulta a taxas atuais. O resultado é salvo com o cadastro e devolvido
em `simulation`; a interface apenas exibe os valores recebidos. Valores calculados
enviados pelo navegador são ignorados. O período é validado no servidor e a data
exibida deriva do protocolo salvo, no fuso de São Paulo.

Blog, sessões de administração, downloads privados e sincronização do Instagram
continuam processados no servidor. A Área do Cliente permanece demonstrativa e
sem integração, conforme o escopo atual. `/api/health` exige a migração atual do
backend; um banco acessível mas desatualizado retorna 503.

A conexão do Instagram pode ser configurada pelo próprio admin, em
`/admin/instagram`, sem editar o ambiente. O token é criptografado no banco; a chave
privada fica em `secrets/instagram.key`, junto ao diretório do SQLite. Preserve ambos
no backup. O formulário não exibe o token salvo e as alterações são lidas pelo worker
sem reiniciar a aplicação. Veja [a configuração do Instagram](docs/instagram.md).

## Blog

Crie o conteúdo em `/admin/blog`. Só artigos publicados aparecem na home e nas rotas
`/blog` e `/blog/slug`. Nenhum artigo fictício é publicado automaticamente.
Capas e categorias usam opções predefinidas. O texto aceita parágrafos e subtítulos
com `##`; HTML é exibido como texto. Não há upload de novas capas nesta versão.

## Verificações

```sh
npm test
npm run lint
npm run build
```

Os testes usam arquivos SQLite reais e temporários isolados;
não precisam de banco de produção nem enviam dados reais aos webhooks.
