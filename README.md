# Open Commerce

Loja virtual de código aberto para o Brasil, que você instala no seu próprio servidor.

Para colocar a sua loja no ar, siga o [guia de instalação](docs/instalacao.md).

> **Em desenvolvimento.** A loja já vende: tem carrinho, entrega, pagamento e acompanhamento do
> pedido. O pagamento e o frete só foram testados com simulações, ainda não com contas reais do
> Mercado Pago e do Melhor Envio. Antes de divulgar a sua loja, faça uma
> [compra de teste](docs/instalacao.md#compra-de-teste).

## Plano da primeira versão

- [x] Monorepo, login do painel, CI e deploy
- [x] Produtos com variações, imagens e estoque
- [x] Loja com três temas e cores personalizáveis
- [x] Carrinho, pedidos, retirada e entrega por motoboy
- [x] Mercado Pago, com Pix e cartão
- [x] Frete pelo Melhor Envio
- [x] E-mails de pedido e guia de instalação

Cada instalação atende uma loja.

## Rodar em desenvolvimento

Requisitos: Node.js 24, pnpm 12 e um MongoDB (o container abaixo ou um cluster gratuito no
[Atlas](https://www.mongodb.com/atlas)).

```bash
cp .env.example .env                       # preencha JWT_SECRET
docker compose --profile mongo up -d mongo # pule se usar o Atlas
pnpm install
pnpm build-packages
pnpm --filter @open-commerce/api seed      # mostra a senha do painel uma única vez
pnpm dev
```

| Aplicação | Endereço                     |
| --------- | ---------------------------- |
| Loja      | http://localhost:5174        |
| Painel    | http://localhost:5173        |
| API       | http://localhost:3333/health |

## Rodar tudo com Docker

No `.env`, use `MONGODB_URI=mongodb://mongo:27017/open-commerce` e preencha `JWT_SECRET`.

```bash
docker compose --profile mongo up -d --build
docker compose exec api node dist/seed.js
```

A loja abre em http://localhost:8097 e o painel em http://localhost:8098. Para publicar em
uma VPS, siga o [guia de instalação](docs/instalacao.md) ou, para o deploy pelo GitHub, veja
[deploy/README.md](deploy/README.md).

## Aparência e dados da loja

No painel, em **Loja**, você escolhe o tema, a cor da marca e a de fundo, com prévia antes de
salvar. As outras cores são calculadas para o texto continuar legível.

| Tema    | Como é                                      | Bom para                      |
| ------- | ------------------------------------------- | ----------------------------- |
| Vitrine | Fotos grandes, quase coladas                | Moda, casa e acessórios       |
| Bancada | Uma peça por vez, com a ficha ao lado       | Feito à mão e encomenda       |
| Rótulo  | Cor da marca em áreas grandes, letra enorme | Comida, cosmético e presentes |

O que você preenche e onde aparece:

- **Logo e nome**: no topo de todas as páginas.
- **Foto de capa e frase**: na abertura da página inicial (`/`). Sem capa, a loja abre com a
  foto de um produto.
- **História**: um trecho na página inicial e o texto completo em `/sobre`.
- **Pagamento e frete**: na página inicial e em cada produto.
- **Resumo e ficha do produto**: na página do produto. O resumo também aparece na lista
  (`/produtos`), e o tema Bancada mostra a ficha na página inicial.
- **Dados de quem vende**: no rodapé, em `/sobre` e em cada produto.
- **Trocas e devoluções**: em `/trocas`.

O que ficar em branco não aparece. O direito de desistir em até 7 dias depois de receber
aparece sempre, na página inicial, em cada produto e em `/trocas`.

## Depoimentos de clientes

No painel, em **Depoimentos**, você cadastra o que os clientes escreveram sobre a loja. Use só
depoimentos reais e com a autorização do cliente: o cadastro pede essa confirmação e guarda a
data. A seção começa desligada. Depois de ligada, a página inicial sorteia até seis
depoimentos visíveis a cada visita.

## Fotos no Cloudflare R2

As fotos dos produtos, da loja e dos depoimentos ficam em um bucket do Cloudflare R2. Sem ele, a
loja funciona normalmente e só o envio de fotos fica desligado.

1. No painel da Cloudflare, abra o R2 e crie um bucket. Deixe-o privado: quem entrega as
   fotos é a API.
2. Crie um token de API do R2 com a permissão **Object Read & Write**, só para esse bucket.
3. Preencha as quatro variáveis no `.env` e
   [aplique a mudança](#aplicar-uma-mudança-no-env):

```bash
R2_ACCOUNT_ID=         # ID da conta na Cloudflare
R2_BUCKET=             # nome do bucket
R2_ACCESS_KEY_ID=      # Access Key ID do token
R2_SECRET_ACCESS_KEY=  # Secret Access Key do token
```

Preencha as quatro ou nenhuma. Com só uma parte, a API não inicia e avisa o que falta.

## Aplicar uma mudança no .env

- **Instalação pelo guia:** use o comando de
  [Aplicar uma mudança no .env](docs/instalacao.md#aplicar-uma-mudança-no-env).
- **Deploy pelo GitHub:** use o `up -d` completo de [deploy/README.md](deploy/README.md#rollback), que
  mantém as versões em produção.
- **`pnpm dev`:** pare e rode de novo.

O `docker compose restart` não serve: ele mantém os valores antigos.

## Pagamento, frete e e-mails

Os três são opcionais e independentes. Preencha as variáveis no `.env` e
[aplique a mudança](#aplicar-uma-mudança-no-env). Com só uma parte de um grupo, a API não inicia e
avisa o que falta.

| Sem configurar | O que acontece                                                       |
| -------------- | -------------------------------------------------------------------- |
| Mercado Pago   | A loja mostra o catálogo, mas não fecha pedidos.                     |
| Melhor Envio   | Sem transportadora. Retirada, motoboy e entrega combinada funcionam. |
| SMTP           | Nenhum e-mail sai. Quem comprou acompanha pela página do pedido.     |

**Mercado Pago.** Em [Suas integrações](https://www.mercadopago.com.br/developers/panel/app), crie
uma aplicação. Os nomes das telas podem ter mudado: esta parte não foi conferida no painel deles.

```bash
STORE_URL=                    # endereço público da loja, com https
MERCADO_PAGO_ACCESS_TOKEN=    # Access Token de produção
MERCADO_PAGO_WEBHOOK_SECRET=  # assinatura secreta, mostrada ao salvar o webhook
```

Na configuração de webhooks da aplicação, informe a URL `https://<loja>/webhooks/mercado-pago` e
marque o evento **Pagamentos**. O nginx precisa levar esse caminho até a API, como em
[deploy/nginx/loja.conf.example](deploy/nginx/loja.conf.example). Se um aviso se perder, a API
consulta os pagamentos sozinha a cada poucos minutos.

Sem https, nenhum aviso chega. A loja ainda encontra os pagamentos sozinha, mas uma devolução ou
contestação feita direto no Mercado Pago só é percebida no primeiro dia depois do pedido.

O pedido espera o pagamento por uma hora. Boleto e pagamento em lotérica ficam de fora, porque
levam dias. Ao cancelar um pedido pago pelo painel, o dinheiro é devolvido antes.

**Melhor Envio.** Gere um token na sua conta, com permissão para calcular fretes (o nome exato da
permissão não foi confirmado). O ambiente de testes tem conta e token próprios.

```bash
MELHOR_ENVIO_TOKEN=
MELHOR_ENVIO_EMAIL=           # contato exigido pelo Melhor Envio
MELHOR_ENVIO_SANDBOX=false    # true: ambiente de testes
```

Ligue a transportadora nas entregas da loja, com o CEP de origem. Ela só aparece quando todos os
produtos do carrinho têm peso e medidas da embalagem.

**E-mails.** Use o SMTP do seu provedor. O endereço do remetente precisa ser um que ele aceite.

```bash
SMTP_HOST=
SMTP_FROM=                    # só o endereço; o nome é o da loja
SMTP_PORT=587                 # 465 usa TLS desde a conexão
SMTP_USER=
SMTP_PASSWORD=
```

Os e-mails também usam `STORE_URL`. O aviso de pedido novo vai para o e-mail cadastrado em **Loja**.

## Estrutura

```
apps/api          Fastify, Zod, Typegoose (MongoDB)
apps/admin        painel: React e Vite
apps/storefront   loja: React Router com renderização no servidor
packages/shared   enums e contratos entre API e telas
.claude/skills    convenções do código, lidas também por agentes
```

As regras de arquitetura estão em [project.md](project.md).

## Contribuir

Abra uma issue antes de mudanças grandes. Antes do pull request, rode:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Licença

[MIT](LICENSE). A skill `frontend-design` é da Anthropic, sob
[Apache 2.0](.claude/skills/frontend-design/LICENSE.txt).
