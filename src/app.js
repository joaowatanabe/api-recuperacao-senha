import express from "express";
import { rotaNaoEncontrada, tratarErros } from "./middlewares/tratarErros.js";
import { criarUsuarioRepository } from "./repositories/usuarioRepository.js";
import { criarUsuarioService } from "./services/usuarioService.js";
import { criarAuthService } from "./services/authService.js";
import { criarRecuperacaoSenhaService } from "./services/recuperacaoSenhaService.js";
import { criarUsuarioController } from "./controllers/usuarioController.js";
import { criarAuthController } from "./controllers/authController.js";
import { criarRecuperacaoSenhaController } from "./controllers/recuperacaoSenhaController.js";
import { criarUsuarioRoutes } from "./routes/usuarioRoutes.js";
import { criarAuthRoutes } from "./routes/authRoutes.js";
import { criarRecuperacaoSenhaRoutes } from "./routes/recuperacaoSenhaRoutes.js";

function criarRastreadorCodigosDev(emailService) {
  const codigosPorEmail = new Map();

  const emailServiceComRastreio = {
    async enviarCodigoRecuperacao(dados) {
      codigosPorEmail.set(dados.para.toLowerCase(), dados.codigo);
      return emailService.enviarCodigoRecuperacao(dados);
    },
  };

  function consultarCodigo(req, res) {
    const email = String(req.query.email ?? "")
      .trim()
      .toLowerCase();
    if (!email) {
      return res.status(400).json({ erro: "Informe o e-mail." });
    }
    const codigo = codigosPorEmail.get(email);
    if (!codigo) {
      return res
        .status(404)
        .json({ erro: "Nenhum código gerado para este e-mail." });
    }
    return res.json({ email, codigo });
  }

  return { emailServiceComRastreio, consultarCodigo };
}

export function criarApp({ db, emailService, emDesenvolvimento = false }) {
  const rastreadorDev = emDesenvolvimento
    ? criarRastreadorCodigosDev(emailService)
    : null;
  const usuarioRepository = criarUsuarioRepository(db);
  const usuarioService = criarUsuarioService(usuarioRepository);
  const authService = criarAuthService(usuarioRepository);
  const recuperacaoSenhaService = criarRecuperacaoSenhaService({
    usuarioRepository,
    emailService: rastreadorDev
      ? rastreadorDev.emailServiceComRastreio
      : emailService,
  });

  const app = express();

  app.use(express.json());
  app.get("/", (req, res) =>
    res.json({ mensagem: "API de recuperação de senha no ar." }),
  );
  app.use(criarUsuarioRoutes(criarUsuarioController(usuarioService)));
  app.use(criarAuthRoutes(criarAuthController(authService)));
  app.use(
    criarRecuperacaoSenhaRoutes(
      criarRecuperacaoSenhaController(recuperacaoSenhaService),
    ),
  );
  if (rastreadorDev) {
    app.get("/dev/codigo-recuperacao", rastreadorDev.consultarCodigo);
  }
  app.use(rotaNaoEncontrada);
  app.use(tratarErros);

  return app;
}
