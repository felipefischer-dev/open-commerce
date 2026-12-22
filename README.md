# Open Commerce

Loja virtual de código aberto para o Brasil, que você instala no seu próprio servidor.

> **Em desenvolvimento.** O painel cadastra os produtos, e a loja mostra o catálogo com o tema
> e as cores que você escolher. Ainda não há carrinho nem pagamento: o botão do produto leva
> ao WhatsApp ou ao e-mail da loja.

## Plano da primeira versão

- [x] Monorepo, login do painel, CI e deploy
- [x] Produtos com variações, imagens e estoque
- [x] Loja com três temas e cores personalizáveis
- [ ] Carrinho, pedidos, retirada e entrega por motoboy
- [ ] Mercado Pago, com Pix e cartão
- [ ] Frete pelo Melhor Envio
- [ ] E-mails de pedido e guia de instalação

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
uma VPS, veja [deploy/README.md](deploy/README.md).

## Aparência e dados da loja

No painel, em **Loja**, você define o nome, o tema (Essencial, Ateliê ou Feira), a cor dos
botões e a do fundo, com prévia antes de salvar. As outras cores são calculadas para o texto
continuar legível. CPF ou CNPJ, endereço, contato e trocas aparecem no rodapé; o que ficar em
branco não aparece.

## Depoimentos de clientes

No painel, em **Depoimentos**, você cadastra o que os clientes escreveram sobre a loja. Use só
depoimentos reais e com a autorização do cliente: o cadastro pede essa confirmação e guarda a
data. A seção começa desligada. Depois de ligada, a página inicial sorteia até seis
depoimentos visíveis a cada visita.

## Fotos no Cloudflare R2

As fotos dos produtos e dos depoimentos ficam em um bucket do Cloudflare R2. Sem ele, a loja
funciona normalmente e só o envio de fotos fica desligado.

1. No painel da Cloudflare, abra o R2 e crie um bucket. Deixe-o privado: quem entrega as
   fotos é a API.
2. Crie um token de API do R2 com a permissão **Object Read & Write**, só para esse bucket.
3. Preencha as quatro variáveis no `.env` e reinicie a API:

```bash
R2_ACCOUNT_ID=         # ID da conta na Cloudflare
R2_BUCKET=             # nome do bucket
R2_ACCESS_KEY_ID=      # Access Key ID do token
R2_SECRET_ACCESS_KEY=  # Secret Access Key do token
```

Preencha as quatro ou nenhuma. Com só uma parte, a API não inicia e avisa o que falta.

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
