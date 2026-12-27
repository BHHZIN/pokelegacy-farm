# PokeLegacy Farm

Projeto independente para acompanhar caçadas no PokeLegacy. O Diário de Caça roda no Windows e guarda os dados localmente. A extensão Gardevoir envia leituras do Analisador e permite habilitar rotinas de jogo por treinador.

| Componente | Onde começar |
| --- | --- |
| Interface em React e TypeScript | [diario/src](diario/src) |
| Aplicativo Tauri, SQLite e ponte local | [diario/src-tauri](diario/src-tauri) |
| Extensão Manifest V3 para Brave | [gardevoir](gardevoir) |
| Guia do usuário | [diario/GUIA.md](diario/GUIA.md) |

## Desenvolvimento

Use Node.js 24 e npm. Para compilar o aplicativo Windows, instale Rust com a ferramenta MSVC, as ferramentas de C++ do Visual Studio e o WebView2. Os comandos abaixo usam PowerShell a partir da raiz do repositório.

```powershell
npm.cmd ci
npm.cmd test
Set-Location diario
npm.cmd ci
npm.cmd run dev
```

O navegador abre a interface de desenvolvimento com dados de demonstração em http://127.0.0.1:1490. O primeiro uso do desktop começa sem saldos ou sessões de exemplo. Defina o treinador em **Perfis e dados**. Os arquivos do OCR são gerados pelas tarefas de desenvolvimento, testes e compilação.

## Testes e pacote Windows

Execute na pasta `diario`.

```powershell
npm.cmd test
npm.cmd run build
cargo test --release --locked --manifest-path src-tauri/Cargo.toml
$env:CHROME_HEADLESS = 'C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe'
node scripts/interface.mjs
npm.cmd run desktop
```

Ajuste o caminho do navegador à instalação local. A verificação de interface usa um perfil isolado. O instalador fica em `diario/src-tauri/target/release/bundle/nsis`.

## Extensão e dados

Carregue a pasta `gardevoir` como extensão sem compactação no Brave. A ponte usa apenas o endereço local `127.0.0.1:34761`. Faça o pareamento pelo Diário. Comece no modo de leitura. As ações automáticas podem gastar recursos do jogo, vender itens de forma definitiva e gerar punições conforme as regras do jogo.

## Como contribuir

Crie uma branch para a mudança, rode os testes relevantes e abra um pull request com o comportamento observado e como reproduzir. Use exemplos fictícios. Não publique códigos de pareamento, perfis, bancos SQLite, capturas de tela pessoais, logs ou credenciais.

Este repositório contém o código-fonte do Diário e da extensão. O jogo, as contas dos usuários e os utilitários específicos de posicionamento de janelas da máquina de desenvolvimento ficam fora do projeto.
