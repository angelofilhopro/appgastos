# Gastos — controle pessoal de gastos

App web simples e pessoal: lance uma compra em segundos pelo celular ou pelo PC e acompanhe tudo num dashboard.

- **Lançamento rápido:** valor, categoria, descrição, forma de pagamento e data. Toque num item para editar ou excluir.
- **Dashboard:** total do mês, comparação com o mês anterior *até o mesmo dia*, média diária, projeção do mês, maior gasto, média dos últimos 6 meses, orçamento com "quanto ainda posso gastar por dia", pizza por categoria, evolução de 12 meses, ritmo acumulado vs. mês anterior, formas de pagamento e destaques automáticos.
- **Extras:** busca, exportação em CSV (abre no Excel/Numbers) e instalação como app na tela inicial do celular.
- **Custo zero:** Vercel (plano Hobby) + Upstash Redis (plano gratuito: 256 MB, 500 mil comandos/mês, o que dá para décadas de uso pessoal).

---

## Publicar na Vercel (uns 10 minutos)

### 1. Suba o código para o GitHub
Crie um repositório **privado** no GitHub e envie esta pasta:

```bash
cd gastos
git init && git add . && git commit -m "Gastos"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/gastos.git
git push -u origin main
```

### 2. Importe o projeto na Vercel
Em [vercel.com/new](https://vercel.com/new), escolha o repositório e clique em **Deploy**. O primeiro deploy vai funcionar, mas o app ainda não abre: faltam o banco e a senha.

### 3. Conecte o banco (gratuito)
No projeto na Vercel: **Storage → Create Database → Upstash for Redis**. Escolha o plano **Free** e a região mais próxima (ex.: `São Paulo` / `sa-east-1`, se disponível). Depois conecte ao projeto.
Isso cria sozinho as variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN`.

### 4. Defina a senha
Em **Settings → Environment Variables**, adicione:

| Nome | Valor |
|---|---|
| `APP_PASSWORD` | sua senha (use algo longo, ex.: 4 palavras aleatórias) |
| `AUTH_SECRET` | *(opcional)* uma string aleatória. Se ficar vazia, o app usa o token do banco como segredo |

### 5. Faça um novo deploy
**Deployments → ⋯ → Redeploy.** Pronto: abra o link, digite a senha e comece a lançar.

### 6. (Opcional) Instale no celular
- **iPhone:** abra o link no Safari → Compartilhar → **Adicionar à Tela de Início**.
- **Android:** Chrome → menu ⋮ → **Instalar app**.

A sessão fica salva por 30 dias em cada aparelho.

---

## Segurança

- Todas as páginas e APIs exigem sessão válida. Sem ela, a API responde 401 e as páginas redirecionam para o login.
- A sessão é um cookie `HttpOnly`, `Secure` e `SameSite=Strict`, assinado com HMAC-SHA256. Não dá para forjar, não pode ser lido por JavaScript e não é enviado por outros sites.
- A senha é comparada em tempo constante. Depois de **8 erros, o IP fica bloqueado por 15 minutos**.
- **Trocar a `APP_PASSWORD` derruba todas as sessões abertas** (útil se perder o celular).
- O banco só é acessado pelo servidor; o token do Upstash nunca vai para o navegador.
- O site pede para não ser indexado (`noindex`) e não pode ser embutido em outros sites.

Para um app pessoal, esse nível é sólido. A única fraqueza real seria uma senha fraca, então use uma senha longa.

---

## Personalizar

- **Categorias e formas de pagamento:** `lib/categories.ts`. Pode renomear o `label` à vontade. Evite mudar o `id` de categorias já usadas.
- **Cores e visual:** `app/globals.css`.
- **Rodar localmente:** `npm install`, depois `APP_PASSWORD=teste npm run dev`. Sem as variáveis do Upstash, os dados ficam só na memória, o que serve para testar.

## Estrutura

```
app/            páginas (dashboard e login) e APIs (/api/expenses, /api/settings, /api/login)
components/     Dashboard, formulário de lançamento e gráficos (SVG, sem bibliotecas)
lib/            autenticação, banco (Upstash Redis), categorias e formatação
middleware.ts   protege todas as rotas
```
