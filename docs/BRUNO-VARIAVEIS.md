# Variáveis e execução automática no Bruno

Este guia explica como funcionam as variáveis do Bruno nesta coleção (`bruno/`) e como rodar o fluxo completo (`01` a `09`) sem precisar copiar e colar e-mail, token JWT ou código de recuperação à mão.

## 1. Environment (`local`) × variável de runtime

No Bruno existem dois escopos principais usados nesta coleção:

| Tipo | Onde fica | Como definir no script | Visível em `⌘E`? | Precedência |
| --- | --- | --- | --- | --- |
| **Environment** (`local`) | `bruno/environments/local.bru` | `bru.setEnvVar("chave", valor)` | Sim | Base |
| **Variável de runtime** | Apenas na memória da execução/sessão | `bru.setVar("chave", valor)` | Não (fica no painel de variáveis da sessão) | **Maior** (sobrescreve o environment) |

Por que esta coleção usa **`bru.setVar(...)`** nos scripts?
- `bruno/environments/local.bru` guarda a configuração base (`baseUrl`, `nome`, `senha`, `novaSenha`) e declara vazias as variáveis dinâmicas (`email`, `token`, `codigo`).
- Quando os scripts preenchem `email`, `token` e `codigo` via `bru.setVar(...)`, os valores ficam apenas em runtime (na memória da sessão) e **nunca sujam `local.bru` no Git com tokens JWT ou dados temporários**.
- Se você quiser que um script atualize o próprio environment (inclusive visível em `⌘E`), existe `bru.setEnvVar("chave", valor)` — sabendo que, no Bruno CLI, `bru.setEnvVar` grava o novo valor no arquivo `local.bru` em disco.

## 2. Onde `{{variavel}}` é usada na coleção

O Bruno substitui qualquer marcação `{{nomeDaVariavel}}` na URL, nos cabeçalhos, na aba **Auth** e no JSON do **Body** antes de enviar a requisição:

- `{{baseUrl}}` → endereço da API (`http://localhost:3000`, definido no environment `local`).
- `{{nome}}`, `{{senha}}`, `{{novaSenha}}` → dados padrão de demonstração definidos no environment `local`.
- `{{email}}` → vazio em `local.bru`; preenchido em runtime pelo pré-request do `01`.
- `{{token}}` → vazio em `local.bru`; preenchido em runtime pelo pós-resposta do `02` (e atualizado no `08`).
- `{{codigo}}` → vazio em `local.bru`; preenchido em runtime pelo pós-resposta do `04`.

## 3. Scripts `pre-request` e `post-response` nesta coleção

1. **`01-cadastrar.bru` (`script:pre-request`)**: gera um e-mail inédito a cada execução para evitar `409 Conflict` ao rodar novamente:
   ```js
   const sufixo = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
   bru.setVar("email", `joao+${sufixo}@exemplo.com`);
   ```
2. **`02-login.bru` e `08-login-senha-nova.bru` (`script:post-response`)**: após o login retornar `200`, extrai `res.body.token` e salva em runtime:
   ```js
   if (res.body?.token) {
     bru.setVar("token", res.body.token);
   }
   ```
3. **`04-recuperar-senha.bru` (`script:post-response`)**: a rota `POST /recuperar-senha` devolve sempre a mesma mensagem genérica (para não revelar se o e-mail existe). Quando a API roda em desenvolvimento (`NODE_ENV=development`), ela expõe a rota auxiliar `GET /dev/codigo-recuperacao`, que o script consulta automaticamente para preencher `codigo`:
   ```js
   if (res.status === 200) {
     const baseUrl = bru.getEnvVar("baseUrl");
     const email = bru.getVar("email") || bru.getEnvVar("email");
     const resp = await bru.sendRequest({
       method: "GET",
       url: `${baseUrl}/dev/codigo-recuperacao`,
       params: { email },
     });
     if (resp?.data?.codigo) {
       bru.setVar("codigo", resp.data.codigo);
     }
   }
   ```
   Em produção (`NODE_ENV=production`), essa rota auxiliar não é registrada (`404`).

## 4. Auth Bearer com `{{token}}`

Na requisição `03-perfil.bru`, a aba **Auth** está configurada como **Bearer Token** com `{{token}}`.
Logo após rodar `02-login.bru`, o Bruno monta automaticamente o cabeçalho:

```http
Authorization: Bearer <jwt-salvo-pelo-02>
```

Sem precisar copiar o token à mão.

## 5. Como ver os valores com `⌘E`

1. Abra a coleção `bruno/` no Bruno e selecione o environment **`local`** no canto superior direito.
2. Pressione **`⌘E`** (macOS) ou **`Ctrl+E`** (Windows/Linux) para abrir as variáveis do environment `local` (`baseUrl`, `nome`, `senha`, `novaSenha` e os campos `email`, `token`, `codigo`).
3. Para inspecionar os valores gerados em runtime durante a sessão (`email`, `token`, `codigo`), clique no ícone de variáveis/globo ao lado do seletor de environment ou veja na aba **Timeline / Console** após enviar a requisição.

## 6. Como rodar na ordem (`01 → 09`)

Suba a API em um terminal (`npm start`) e escolha uma das opções:

- **Coleção inteira pela interface (Runner):** clique nos três pontinhos da coleção → **Run** → selecione o environment **`local`** → **Run Collection**.
- **Passo a passo manual na interface:** clique em **Send** na ordem de `01` até `09` (`01` → `02` → `03` → `04` → `05` → `06` → `07` → `08` → `09`).
- **Via terminal (Bruno CLI):**
  ```bash
  cd bruno
  npx @usebruno/cli run --env local
  ```

> **Atenção ao rate limit:** as rotas `/login`, `/recuperar-senha` e `/redefinir-senha` permitem até 10 chamadas a cada 15 minutos por IP. Se rodar muitas vezes seguidas e receber `429`, reinicie a API (`npm start`) para zerar os contadores.

## 7. O que fazer se o professor mudar o e-mail ou a senha à mão

- **Mudou `senha` ou `novaSenha` no `⌘E` antes de começar:** rode normalmente de `01` a `09`. Como `senha` e `novaSenha` vêm direto do environment, o `01` cadastra com a nova senha, o `02` faz login com ela, o `07` redefine para `{{novaSenha}}` e o `08` testa o login novo.
- **Mudou `senha` no `⌘E` depois de já ter rodado o `01`:** o usuário já está salvo no banco com a senha anterior, então o `02` devolverá `401`. Rode novamente desde o `01` para cadastrar um novo usuário com a senha editada.
- **Mudou `email` à mão no `⌘E`:**
  - Lembre que **variável de runtime (`bru.setVar`) tem prioridade sobre o environment (`⌘E`)**. Se você já tiver rodado o `01` antes na mesma sessão, limpe a variável de runtime `email` (ou reabra a coleção) para o valor do `⌘E` passar a valer.
  - Se o e-mail editado **já estiver cadastrado** no banco com a `{{senha}}` do `⌘E`, pule o `01` e rode do `02` ao `09` (porque o `script:pre-request` do `01` gera um e-mail novo a cada execução para evitar `409`).
  - Se quiser cadastrar exatamente esse e-mail no `01`, comente temporariamente o bloco `script:pre-request` do `01` antes de clicar em **Send** (lembrando que uma segunda tentativa com o mesmo e-mail retornará `409`).
