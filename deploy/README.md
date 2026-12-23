# Deploy em uma VPS

Este é o caminho de quem desenvolve. Para só instalar a loja, siga o
[guia de instalação](../docs/instalacao.md), que dispensa o GitHub.

Docker Compose atrás do nginx do host. Todo push na `main` dispara
`.github/workflows/deploy.yml`, que builda só o que mudou, publica no `ghcr.io` e atualiza a
VPS por SSH. Enquanto a variável `SSH_HOST` não existir no GitHub, o workflow é pulado.

```
internet → nginx (host, 80/443)
  minhaloja.com.br             → 127.0.0.1:8097  (storefront)
  admin.minhaloja.com.br       → 127.0.0.1:8098  (admin)
  admin.minhaloja.com.br/api/  → 127.0.0.1:3360  (api, sem o prefixo /api)
```

A VPS precisa de Docker com o plugin Compose, nginx, certbot e um usuário `deploy` com grupo
próprio, acesso por chave e sudo sem senha.

## 1. Preparar a VPS (uma vez)

Confira que as portas 3360, 8097 e 8098 estão livres:

```bash
sudo ss -ltnp | grep -E ':(3360|8097|8098)\b'
```

Crie o diretório e o `.env`, a partir de [.env.example](.env.example):

```bash
sudo install -d -m 750 -g deploy /opt/open-commerce
sudo nano /opt/open-commerce/.env
sudo chmod 600 /opt/open-commerce/.env
```

No MongoDB Atlas, libere o IP da VPS em Network Access.

Para enviar fotos, siga [Fotos no Cloudflare R2](../README.md#fotos-no-cloudflare-r2).

## 2. nginx e certificado

Aponte o DNS dos dois endereços para a VPS e instale
[nginx/loja.conf.example](nginx/loja.conf.example) com o seu domínio:

```bash
sudo cp loja.conf /etc/nginx/sites-available/
sudo ln -s /etc/nginx/sites-available/loja.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d minhaloja.com.br -d www.minhaloja.com.br -d admin.minhaloja.com.br
```

## 3. Ligar o deploy no GitHub

| Tipo     | Nome              | Conteúdo                                                                     |
| -------- | ----------------- | ---------------------------------------------------------------------------- |
| Secret   | `SSH_SECRET`      | Chave privada só de deploy, sem passphrase                                   |
| Variable | `SSH_USER`        | `deploy`                                                                     |
| Variable | `SSH_FINGERPRINT` | `ssh-keyscan -t ed25519 <host> \| ssh-keygen -lf -`, só a parte `SHA256:...` |
| Variable | `SSH_HOST`        | IP da VPS. **Por último**: é ela que liga o deploy                           |

Depois rode **Actions → Deploy → Run workflow** e crie a conta do painel uma vez:

```bash
cd /opt/open-commerce
sudo docker --config .docker compose --env-file .env --env-file release.env exec api node dist/seed.js
```

## Rollback

`release.env` guarda a tag em produção de cada serviço. Troque pela tag `sha-` anterior e
suba. O próximo deploy substitui o rollback.

```bash
cd /opt/open-commerce
sudo nano release.env          # ex.: API_TAG=sha-abc1234
sudo docker --config .docker compose --env-file .env --env-file release.env up -d
```
