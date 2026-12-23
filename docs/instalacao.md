# Instalar a sua loja

> Comprar pelo site ainda depende das páginas de carrinho e pagamento, que estão em
> desenvolvimento. O resto deste guia já vale.

Este guia leva a loja do zero até o ar, em um servidor seu. Você vai digitar comandos em um
terminal, copiando daqui. Não é preciso programar, mas é preciso ter calma e ler as mensagens. Se
preferir, peça a alguém com experiência em servidores: com este guia, a pessoa tem tudo de que
precisa.

Nos exemplos, troque `minhaloja.com.br` pelo seu domínio. As telas de outras empresas não foram
conferidas para este guia, e **os nomes das telas podem ter mudado**.

1. [O que você precisa](#o-que-você-precisa)
2. [Preparar o servidor](#preparar-o-servidor)
3. [Baixar a loja e preencher o .env](#baixar-a-loja-e-preencher-o-env)
4. [Ligar a loja](#ligar-a-loja)
5. [Criar a primeira senha](#criar-a-primeira-senha)
6. [Domínio e HTTPS](#domínio-e-https)
7. [Conferir se está no ar](#conferir-se-está-no-ar)
8. [Preencher a loja no painel](#preencher-a-loja-no-painel)
9. [Mercado Pago](#mercado-pago)
10. [Melhor Envio](#melhor-envio)
11. [E-mails](#e-mails)
12. [Fotos](#fotos)
13. [Compra de teste](#compra-de-teste)
14. [Atualizar](#atualizar)
15. [Cópia de segurança](#cópia-de-segurança)
16. [Problemas comuns](#problemas-comuns)

## O que você precisa

| O quê                                     | Custa?                                                   |
| ----------------------------------------- | -------------------------------------------------------- |
| Servidor (VPS) com Ubuntu ou Debian       | Sim, em geral por mês                                    |
| Domínio, como `minhaloja.com.br`          | Sim, em geral por ano                                    |
| Open Commerce e certificado HTTPS         | Não                                                      |
| Conta no Mercado Pago, para receber       | Eles cobram tarifa por venda: confira no site deles      |
| Conta no Melhor Envio (opcional)          | Você paga os fretes que contratar: confira no site deles |
| Servidor de e-mail, SMTP (opcional)       | Depende do provedor                                      |
| Cloudflare R2, para as fotos dos produtos | Depende do uso: confira no site deles                    |

A empresa do servidor informa um endereço IP e como entrar nele, quase sempre por SSH:

```bash
ssh usuario@IP_DO_SERVIDOR
```

Todos os comandos daqui em diante são digitados dentro do servidor.

## Preparar o servidor

Instale o Docker seguindo a página oficial, para [Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
ou [Debian](https://docs.docker.com/engine/install/debian/). Depois, instale os outros programas:

```bash
sudo apt update
sudo apt install git nano openssl nginx certbot python3-certbot-nginx
```

Confira o Docker. Os dois comandos precisam mostrar uma versão:

```bash
sudo docker --version
sudo docker compose version
```

Se o servidor tiver um firewall, libere as portas 80 e 443, além da que você usa para entrar por
SSH. As outras portas da loja só atendem dentro do próprio servidor.

## Baixar a loja e preencher o .env

```bash
cd ~
git clone https://github.com/felipefischer-dev/open-commerce.git
cd open-commerce
cp .env.example .env
chmod 600 .env
```

O arquivo `.env` guarda as configurações e as senhas da loja. Não mostre o conteúdo dele a ninguém.
Gere um código secreto e copie o resultado:

```bash
openssl rand -hex 32
```

Abra o arquivo com `nano .env` e deixe estas linhas assim, com o seu código e o seu domínio:

```bash
MONGODB_URI=mongodb://mongo:27017/open-commerce
JWT_SECRET=cole-aqui-o-codigo-gerado
ADMIN_ORIGIN=https://admin.minhaloja.com.br
STORE_URL=https://minhaloja.com.br
TRUST_PROXY=uniquelocal
```

A linha `TRUST_PROXY` vem com `#` na frente: apague o `#`. Não ponha barra no fim dos endereços e não
mexa no resto por enquanto. Para salvar no nano, aperte `Ctrl+O`, `Enter` e `Ctrl+X`.

Se uma senha tiver o símbolo `$`, escreva-a entre aspas simples: `'se$nha'`.

## Ligar a loja

Dentro da pasta `~/open-commerce`:

```bash
sudo docker compose --profile mongo up -d --build
```

A primeira vez demora, porque a loja é montada no servidor. Depois, confira:

```bash
sudo docker compose --profile mongo ps
```

`api`, `admin`, `storefront` e `mongo` precisam aparecer como `Up`. Se algum ficar reiniciando, veja
[A API não inicia](#a-api-não-inicia).

## Criar a primeira senha

```bash
sudo docker compose exec api node dist/seed.js
```

O comando mostra o login `admin` e uma senha, **uma única vez**. Guarde a senha: você vai usá-la para
entrar no painel e trocá-la em **Conta**.

## Domínio e HTTPS

Onde você registrou o domínio, abra a configuração de DNS e crie três registros do tipo **A**, todos
com o IP do servidor: um para `minhaloja.com.br`, um para `www` e um para `admin`. A mudança pode
levar algumas horas para valer.

Prepare o arquivo do nginx, que leva cada endereço à parte certa da loja. Troque
`SEUDOMINIO.com.br` pelo seu:

```bash
cd ~
sed 's/minhaloja\.com\.br/SEUDOMINIO.com.br/g' open-commerce/deploy/nginx/loja.conf.example > loja.conf
```

Na mesma pasta, rode os comandos de
[nginx e certificado](../deploy/README.md#2-nginx-e-certificado), com o seu domínio no último deles.
Ele cria o certificado e liga o HTTPS. Não copie o `loja.conf` de novo depois disso: apagaria o HTTPS.

## Conferir se está no ar

Abra no navegador, com o seu domínio:

- `https://minhaloja.com.br`: a loja, ainda sem produtos.
- `https://admin.minhaloja.com.br`: a entrada do painel.
- `https://admin.minhaloja.com.br/api/health`: precisa mostrar `{"ok":true}`.

Entre no painel com o login `admin` e a senha que você guardou. Troque a senha em **Conta**.

## Preencher a loja no painel

A página **Início** mostra o que falta para vender pelo site. Siga esta ordem:

1. **Loja**: nome, aparência, CPF ou CNPJ, endereço, contato e trocas. O WhatsApp é necessário para a
   entrega combinada, e o e-mail recebe o aviso de pedido novo.
2. **Produtos**: cadastre, informe o estoque e mude a situação para **Publicado**. Peso e medidas da
   embalagem só são necessários para a transportadora. Para enviar fotos, veja [Fotos](#fotos).
3. **Entregas**: ligue pelo menos uma forma de entrega e salve.

## Mercado Pago

Sem ele, a loja mostra os produtos, mas não fecha pedidos. Siga a parte **Mercado Pago** de
[Pagamento, frete e e-mails](../README.md#pagamento-frete-e-e-mails) para conseguir as duas chaves.
O endereço do aviso (webhook) é `https://minhaloja.com.br/webhooks/mercado-pago`, com o seu domínio.

Preencha as duas chaves no `.env` e confira se `STORE_URL` está certo. Depois, aplique:

### Aplicar uma mudança no .env

Vale para qualquer mudança nesse arquivo:

```bash
cd ~/open-commerce
nano .env
sudo docker compose --profile mongo up -d
```

Não use `docker compose restart`: ele mantém os valores antigos. Em um minuto, confira em **Início**
se o item ficou como pronto.

## Melhor Envio

Opcional: só para oferecer transportadora. Consiga o token na parte **Melhor Envio** de
[Pagamento, frete e e-mails](../README.md#pagamento-frete-e-e-mails), preencha as variáveis e
[aplique a mudança](#aplicar-uma-mudança-no-env).

Depois, no painel, abra **Entregas**, ligue a transportadora e informe o CEP de onde os pacotes saem.
Ela só aparece para quem compra quando todos os produtos do carrinho têm peso e medidas da embalagem.
O painel calcula o frete, mas não compra a etiqueta: isso é feito no site do Melhor Envio.

## E-mails

Opcional. Sem e-mails, quem compra acompanha pela página do pedido, e você confere os pedidos novos no
painel. Peça ao seu provedor de e-mail os dados de SMTP e siga a parte **E-mails** de
[Pagamento, frete e e-mails](../README.md#pagamento-frete-e-e-mails). Depois,
[aplique a mudança](#aplicar-uma-mudança-no-env).

O aviso de pedido novo só chega se o e-mail da loja estiver preenchido em **Loja**.

## Fotos

As fotos ficam no Cloudflare R2. Siga [Fotos no Cloudflare R2](../README.md#fotos-no-cloudflare-r2) e
[aplique a mudança](#aplicar-uma-mudança-no-env). Sem isso, tudo funciona, menos o envio de fotos.

## Compra de teste

Só é possível quando as páginas de carrinho e pagamento estiverem prontas. Com as chaves de produção,
**a cobrança é de verdade**. Use um produto barato:

1. Compre pela loja, como um cliente faria, e pague.
2. No painel, abra **Pedidos**. O pedido precisa aparecer como **Pago** em alguns minutos.
3. Abra o pedido e use **Cancelar e devolver o dinheiro**.
4. Confira no Mercado Pago se a devolução apareceu. O número do pagamento está na página do pedido.

## Atualizar

Faça antes uma [cópia de segurança](#cópia-de-segurança). Depois:

```bash
cd ~/open-commerce
git pull
sudo docker compose --profile mongo up -d --build
```

A loja pode ficar fora do ar por alguns instantes. O `.env` e os dados continuam como estavam.

## Cópia de segurança

Produtos, pedidos e configurações ficam no banco de dados. Este comando guarda tudo em um arquivo com
a data no nome:

```bash
cd ~/open-commerce
sudo docker compose --profile mongo exec -T mongo mongodump --archive --gzip --db open-commerce > ~/loja-$(date +%F).gz
ls -lh ~/loja-*.gz
```

O arquivo não pode ter tamanho zero. Ele contém dados de clientes: guarde em lugar seguro e **fora do
servidor**. No seu computador, copie assim:

```bash
scp usuario@IP_DO_SERVIDOR:loja-2026-01-31.gz .
```

Guarde também uma cópia do `.env`. As fotos ficam no R2 e não entram nesse arquivo.

Para restaurar, use o nome do seu arquivo. **Os dados atuais são trocados pelos da cópia**:

```bash
cd ~/open-commerce
sudo docker compose stop api
sudo docker compose --profile mongo exec -T mongo mongorestore --archive --gzip --drop < ~/loja-2026-01-31.gz
sudo docker compose --profile mongo up -d
```

Faça um teste de restauração em outro servidor antes de precisar dela. Nunca rode
`docker compose down -v`: o `-v` apaga o banco de dados.

## Problemas comuns

### A API não inicia

Veja as últimas mensagens:

```bash
cd ~/open-commerce
sudo docker compose logs --tail 50 api
```

Quando falta algo no `.env`, a mensagem diz o nome, como `Falta: MERCADO_PAGO_WEBHOOK_SECRET`. Cada
serviço opcional precisa de todas as variáveis dele, ou de nenhuma. Corrija e
[aplique a mudança](#aplicar-uma-mudança-no-env).

### A montagem para no meio

Se aparecer `Killed`, o servidor ficou sem memória. Use um servidor com mais memória e repita o
comando.

### Esqueci a senha do painel

Não há recuperação por e-mail. Os comandos abaixo apagam **todas as contas do painel** e criam uma
nova. Produtos e pedidos não mudam.

```bash
cd ~/open-commerce
sudo docker compose --profile mongo exec mongo mongosh open-commerce --quiet --eval 'db.users.deleteMany({})'
sudo docker compose exec api node dist/seed.js
```

### O pagamento não foi confirmado

1. Espere alguns minutos: se o aviso do Mercado Pago se perder, a loja consulta sozinha.
2. Confira se o pagamento aparece como aprovado no Mercado Pago.
3. Confira o endereço do aviso e a assinatura secreta em [Mercado Pago](#mercado-pago). Os dois
   precisam ser da mesma aplicação.
4. Veja as mensagens da API, com o comando de [A API não inicia](#a-api-não-inicia).

Não prepare o pedido enquanto ele não aparecer como **Pago**. Depois do prazo, o pedido é cancelado, e
um pagamento atrasado é devolvido.

### O envio de fotos está desligado

Falta configurar o R2: veja [Fotos](#fotos). Se já preencheu, confira se
[aplicou a mudança](#aplicar-uma-mudança-no-env).

## Para quem desenvolve

O deploy automático pelo GitHub, sem montar a loja no servidor, está em
[deploy/README.md](../deploy/README.md). É um caminho alternativo: não misture os dois no mesmo
servidor.
